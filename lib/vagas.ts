import { db } from './db.js'
import { estimarPublicacao } from './texto.js'
import { COLUNAS_ANALISE, JUNTAR_ANALISE, paraAnalise, paraTraducao } from './analise.js'
import { avaliar } from './filtros.js'
import { PROXIMOS, type Execucao, type Filtros, type Status, type Vaga, type VagaExtraida } from './tipos.js'

type Linha = Record<string, unknown>

function paraVaga(l: Linha, filtros: Filtros): Vaga {
  const base: VagaExtraida = {
    slug: l.slug as string,
    titulo: l.titulo as string,
    descricao: l.descricao as string,
    url: l.url as string,
    orcamentoTexto: l.orcamento_texto as string | null,
    orcamentoMin: l.orcamento_min == null ? null : Number(l.orcamento_min),
    orcamentoMax: l.orcamento_max == null ? null : Number(l.orcamento_max),
    moeda: l.moeda as string | null,
    porHora: l.por_hora as boolean,
    habilidades: l.habilidades as string[],
    pais: l.pais as string | null,
    cliente: l.cliente as string | null,
    propostas: l.propostas as number | null,
    publicadaTexto: l.publicada_texto as string | null,
    urgente: l.urgente as boolean,
    pagamentoVerificado: l.pagamento_verificado as boolean | null,
  }
  return {
    ...base,
    id: Number(l.id),
    status: l.status as Status,
    encontradaEm: new Date(l.encontrada_em as string).toISOString(),
    atualizadaEm: new Date((l.atualizada_em ?? l.encontrada_em) as string).toISOString(),
    valorGanho: l.valor_ganho == null ? null : Number(l.valor_ganho),
    publicadaEm: new Date((l.publicada_em ?? l.encontrada_em) as string).toISOString(),
    ...avaliar(base, filtros),
    analise: paraAnalise(l),
    traducao: paraTraducao(l),
    descricaoCompleta: l.descricao_completa === true,
    detalhePedido: l.detalhe_pedido_em != null && l.descricao_completa !== true,
    temProposta: l.tem_proposta === true,
  }
}

/** Grava só as vagas que ainda não existem e devolve as novas (com id). */
export async function inserirNovas(vagas: VagaExtraida[], notificada: boolean): Promise<(VagaExtraida & { id: number })[]> {
  if (vagas.length === 0) return []
  const sql = db()
  const linhas = vagas.map((v) => ({
    slug: v.slug,
    titulo: v.titulo,
    descricao: v.descricao,
    url: v.url,
    orcamento_texto: v.orcamentoTexto,
    orcamento_min: v.orcamentoMin,
    orcamento_max: v.orcamentoMax,
    moeda: v.moeda,
    por_hora: v.porHora,
    habilidades: v.habilidades,
    pais: v.pais,
    cliente: v.cliente,
    propostas: v.propostas,
    publicada_texto: v.publicadaTexto,
    publicada_em: estimarPublicacao(v.publicadaTexto),
    urgente: v.urgente,
    pagamento_verificado: v.pagamentoVerificado,
    notificada,
  }))
  const inseridas = await sql`insert into vaga ${sql(linhas)} on conflict (slug) do nothing returning id, slug`
  const ids = new Map(inseridas.map((r) => [r.slug as string, Number(r.id)]))
  return vagas.filter((v) => ids.has(v.slug)).map((v) => ({ ...v, id: ids.get(v.slug)! }))
}

/**
 * Atualiza vagas que já existem com o que a lista mostra agora: título ou descrição
 * mais completos, número de propostas e uma estimativa melhor de quando foi publicada.
 */
export async function completarTextos(vagas: VagaExtraida[], agora: Date = new Date()) {
  const sql = db()
  // Só regrava a linha quando algo mudou: a extensão manda a mesma página a cada poucos minutos.
  for (const v of vagas) {
    const publicada = estimarPublicacao(v.publicadaTexto, agora)
    await sql`update vaga set
        titulo = case when length(${v.titulo}) > length(titulo) then ${v.titulo} else titulo end,
        descricao = case when length(${v.descricao}) > length(descricao) then ${v.descricao} else descricao end,
        propostas = coalesce(${v.propostas}, propostas),
        publicada_texto = coalesce(${v.publicadaTexto}, publicada_texto),
        publicada_em = case
          when ${publicada}::timestamptz is null then publicada_em
          when publicada_em is null then ${publicada}::timestamptz
          else least(publicada_em, ${publicada}::timestamptz) end
      where slug = ${v.slug} and (
        length(${v.titulo}) > length(titulo) or length(${v.descricao}) > length(descricao)
        or propostas is distinct from coalesce(${v.propostas}, propostas)
        or publicada_texto is distinct from coalesce(${v.publicadaTexto}, publicada_texto)
        or (${publicada}::timestamptz is not null and (publicada_em is null or ${publicada}::timestamptz < publicada_em)))`
  }
}

export async function totalDeVagas(): Promise<number> {
  const [r] = await db()`select count(*)::int as n from vaga`
  return r.n
}

export async function marcarNotificadas(ids: number[]) {
  if (ids.length) await db()`update vaga set notificada = true where id in ${db()(ids)}`
}

export async function listarVagas(filtros: Filtros, status: Status | null, limite = 200): Promise<Vaga[]> {
  const sql = db()
  const linhas = await sql`
    select v.*, ${sql.unsafe(COLUNAS_ANALISE)} from vaga v ${sql.unsafe(JUNTAR_ANALISE)}
    ${status ? sql`where v.status = ${status}` : sql``}
    order by coalesce(v.publicada_em, v.encontrada_em) desc, v.id desc
    limit ${limite}`
  return linhas.map((l) => paraVaga(l, filtros))
}

export async function obterVaga(id: number, filtros: Filtros): Promise<Vaga | null> {
  const sql = db()
  const [l] = await sql`select v.*, ${sql.unsafe(COLUNAS_ANALISE)} from vaga v ${sql.unsafe(JUNTAR_ANALISE)} where v.id = ${id}`
  return l ? paraVaga(l, filtros) : null
}

/** Várias vagas de uma vez (uma consulta só). */
export async function obterVagas(ids: number[], filtros: Filtros): Promise<Map<number, Vaga>> {
  if (!ids.length) return new Map()
  const sql = db()
  const linhas = await sql`select v.*, ${sql.unsafe(COLUNAS_ANALISE)} from vaga v ${sql.unsafe(JUNTAR_ANALISE)} where v.id in ${sql(ids)}`
  return new Map(linhas.map((l) => [Number(l.id), paraVaga(l, filtros)]))
}

export type ResultadoMudanca = { ok: true; status: Status } | { ok: false; motivo: 'nao_encontrada' | 'invalida' }

/** Leva a vaga um passo para a frente no fluxo (PROXIMOS) e registra no histórico. */
export async function mudarStatus(id: number, status: Status, valorGanho: number | null = null): Promise<ResultadoMudanca> {
  return db().begin(async (tx) => {
    const [atual] = await tx`select status from vaga where id = ${id} for update`
    if (!atual) return { ok: false, motivo: 'nao_encontrada' } as const
    if (atual.status === status) return { ok: true, status } as const
    if (!PROXIMOS[atual.status as Status].includes(status)) return { ok: false, motivo: 'invalida' } as const
    await tx`update vaga set status = ${status}, atualizada_em = now(), valor_ganho = ${status === 'aprovada' ? valorGanho : null} where id = ${id}`
    await tx`insert into evento_status (vaga_id, status) values (${id}, ${status})`
    return { ok: true, status } as const
  })
}

/** Desfaz o último passo: apaga o passo do histórico e volta para o status anterior. */
export async function voltarStatus(id: number): Promise<ResultadoMudanca> {
  return db().begin(async (tx) => {
    const [atual] = await tx`select status from vaga where id = ${id} for update`
    if (!atual) return { ok: false, motivo: 'nao_encontrada' } as const
    if (atual.status === 'nova') return { ok: false, motivo: 'invalida' } as const
    const [ultimo] = await tx`
      select id from evento_status where vaga_id = ${id} and status = ${atual.status} order by em desc, id desc limit 1`
    if (ultimo) await tx`delete from evento_status where id = ${ultimo.id}`
    const [anterior] = await tx`select status from evento_status where vaga_id = ${id} order by em desc, id desc limit 1`
    const status = (anterior?.status ?? 'nova') as Status
    await tx`update vaga set status = ${status}, atualizada_em = now(), valor_ganho = null where id = ${id}`
    return { ok: true, status } as const
  })
}

/** Vagas que o Claude ainda não analisou (sem as descartadas), da mais recente para a mais antiga. */
export async function listarSemAnalise(filtros: Filtros, limite = 30): Promise<Vaga[]> {
  const sql = db()
  const linhas = await sql`
    select v.*, ${sql.unsafe(COLUNAS_ANALISE)} from vaga v ${sql.unsafe(JUNTAR_ANALISE)}
    where a.vaga_id is null and v.status <> 'descartada' and v.encontrada_em > now() - interval '3 days'
    order by coalesce(v.publicada_em, v.encontrada_em) desc, v.id desc
    limit ${limite}`
  return linhas.map((l) => paraVaga(l, filtros))
}

export async function contarPorStatus(): Promise<Record<string, number>> {
  const sql = db()
  const linhas = await sql`select status, count(*)::int as n from vaga group by status`
  const contagem: Record<string, number> = Object.fromEntries(linhas.map((l) => [l.status, l.n]))
  // Etapa Propostas: em Interessa e com proposta pronta (sai da contagem de Interessa).
  const [p] = await sql`
    select count(*)::int as n from vaga v join vaga_proposta pr on pr.vaga_id = v.id
    where v.status = 'interessa' and not pr.refazer`
  contagem.propostas = p.n
  if (contagem.interessa) contagem.interessa -= p.n
  return contagem
}

export async function iniciarExecucao(): Promise<number> {
  const [r] = await db()`insert into execucao_robo default values returning id`
  return Number(r.id)
}

export async function terminarExecucao(id: number, dados: { encontradas: number; novas: number; notificadas: number; erro: string | null }) {
  const sql = db()
  await sql`update execucao_robo set fim = now(), encontradas = ${dados.encontradas}, novas = ${dados.novas},
            notificadas = ${dados.notificadas}, erro = ${dados.erro} where id = ${id}`
  await sql`delete from execucao_robo where inicio < now() - interval '30 days'`
}

export async function ultimaExecucao(): Promise<Execucao | null> {
  const [l] = await db()`select * from execucao_robo order by inicio desc limit 1`
  if (!l) return null
  return {
    inicio: new Date(l.inicio).toISOString(),
    fim: l.fim ? new Date(l.fim).toISOString() : null,
    encontradas: l.encontradas,
    novas: l.novas,
    notificadas: l.notificadas,
    erro: l.erro,
  }
}

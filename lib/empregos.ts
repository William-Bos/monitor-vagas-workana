// Vagas de emprego: gravação, lista, fluxo de status e o que a extensão lê do LinkedIn.
import { db } from './db.js'
import { estimarPublicacao } from './texto.js'
import { avaliarEmprego, completarFiltrosEmprego } from './filtros-emprego.js'
import { dataPublicacao, detectarContrato, ehBloqueio, extrairDetalhe, extrairEmpregos, urlBusca, urlDetalhe } from './linkedin.js'
import { atualizarCandidatura, cancelarCandidatura, paraCandidatura, paraResposta } from './candidaturas.js'
import {
  PROXIMOS_EMPREGO,
  type Emprego,
  type FiltrosEmprego,
  type SituacaoEmpregos,
  type StatusEmprego,
} from './tipos-emprego.js'

type Linha = Record<string, unknown>

export async function obterFiltrosEmprego(): Promise<FiltrosEmprego> {
  const [l] = await db()`select valor from configuracao where chave = 'filtros_emprego'`
  return completarFiltrosEmprego(l?.valor as Partial<FiltrosEmprego> | undefined)
}

export async function salvarFiltrosEmprego(f: FiltrosEmprego): Promise<void> {
  const sql = db()
  await sql`insert into configuracao (chave, valor) values ('filtros_emprego', ${sql.json(f as never)})
            on conflict (chave) do update set valor = excluded.valor`
}

const SELECT = `
  select e.*, a.nota, a.resumo as a_resumo, a.pontos_bons, a.pontos_ruins, a.etiquetas, a.email_assunto, a.email_corpo,
         a.curriculo_md as a_curriculo, a.criada_em as a_em, a.contrato as a_contrato, a.email_contato as a_email,
         c.id as c_id, c.situacao, c.para, c.assunto as c_assunto, c.corpo as c_corpo, c.curriculo_md as c_curriculo,
         c.enviar_apos, c.enviada_em, c.erro as c_erro
  from emprego e
  left join emprego_analise a on a.emprego_id = e.id
  left join candidatura c on c.emprego_id = e.id`

function paraEmprego(l: Linha, filtros: FiltrosEmprego, respostas: Linha[] = []): Emprego {
  const base = {
    id: Number(l.id),
    codigo: l.codigo as string,
    fonte: l.fonte as string,
    titulo: l.titulo as string,
    empresa: (l.empresa as string) ?? null,
    local: (l.local as string) ?? null,
    modalidade: (l.modalidade as Emprego['modalidade']) ?? null,
    contrato: ((l.a_contrato ?? l.contrato) as Emprego['contrato']) ?? null,
    nivel: (l.nivel as string) ?? null,
    salarioTexto: (l.salario_texto as string) ?? null,
    descricao: l.descricao as string,
    descricaoCompleta: l.descricao_completa === true,
    url: l.url as string,
    candidaturaUrl: (l.candidatura_url as string) ?? null,
    simplificada: l.candidatura_simplificada === true,
    emailContato: ((l.a_email ?? l.email_contato) as string) ?? null,
    publicadaEm: new Date((l.publicada_em ?? l.encontrada_em) as string).toISOString(),
    encontradaEm: new Date(l.encontrada_em as string).toISOString(),
    status: l.status as StatusEmprego,
  }
  return {
    ...base,
    ...avaliarEmprego(base, filtros),
    traducao: l.titulo_pt ? { titulo: l.titulo_pt as string, descricao: (l.descricao_pt as string) ?? '' } : null,
    analise:
      l.nota == null
        ? null
        : {
            nota: Number(l.nota),
            resumo: l.a_resumo as string,
            pontosBons: (l.pontos_bons as string[]) ?? [],
            pontosRuins: (l.pontos_ruins as string[]) ?? [],
            etiquetas: (l.etiquetas as string[]) ?? [],
            emailAssunto: (l.email_assunto as string) ?? null,
            emailCorpo: (l.email_corpo as string) ?? null,
            curriculoMd: (l.a_curriculo as string) ?? null,
            criadaEm: new Date(l.a_em as string).toISOString(),
          },
    candidatura: paraCandidatura(l),
    respostas: respostas.map(paraResposta),
  }
}

async function respostasDe(ids: number[]): Promise<Map<number, Linha[]>> {
  const mapa = new Map<number, Linha[]>()
  if (!ids.length) return mapa
  const linhas = await db()`
    select r.*, c.emprego_id from resposta_email r join candidatura c on c.id = r.candidatura_id
    where c.emprego_id = any(${ids}) order by r.recebida_em desc`
  for (const r of linhas) {
    const id = Number(r.emprego_id)
    mapa.set(id, [...(mapa.get(id) ?? []), r])
  }
  return mapa
}

export async function listarEmpregos(filtros: FiltrosEmprego, status: StatusEmprego | null, limite = 300): Promise<Emprego[]> {
  const sql = db()
  const linhas = status
    ? await sql.unsafe(`${SELECT} where e.status = $1 order by coalesce(a.nota, -1) desc, coalesce(e.publicada_em, e.encontrada_em) desc limit $2`, [status, limite])
    : await sql.unsafe(`${SELECT} order by e.encontrada_em desc limit $1`, [limite])
  const respostas = await respostasDe(linhas.map((l) => Number(l.id)))
  return linhas.map((l) => paraEmprego(l, filtros, respostas.get(Number(l.id))))
}

export async function obterEmprego(id: number, filtros: FiltrosEmprego): Promise<Emprego | null> {
  const [l] = await db().unsafe(`${SELECT} where e.id = $1`, [id])
  if (!l) return null
  return paraEmprego(l, filtros, (await respostasDe([id])).get(id))
}

export async function contarEmpregosPorStatus(): Promise<Partial<Record<StatusEmprego, number>>> {
  const linhas = await db()`select status, count(*)::int as n from emprego group by status`
  return Object.fromEntries(linhas.map((l) => [l.status, l.n]))
}

export async function situacaoEmpregos(): Promise<SituacaoEmpregos> {
  const sql = db()
  const [ultima] = await sql`select * from execucao_linkedin order by em desc limit 1`
  const [gmail] = await sql`select valor from configuracao where chave = 'gmail_ultimo_contato'`
  return {
    ultimaLeitura: ultima
      ? { em: new Date(ultima.em).toISOString(), busca: ultima.busca, encontradas: ultima.encontradas, novas: ultima.novas, erro: ultima.erro }
      : null,
    gmail: { ultimoContato: (gmail?.valor as string) ?? null },
  }
}

// ---------- Extensão: o que buscar e o que chegou ----------

const MAX_TENTATIVAS = 2

/** Próxima busca da rodízio (uma por rodada, para não chamar atenção) e as páginas de vaga para ler. */
export async function proximaLeitura(): Promise<{ indice: number; url: string; detalhes: { id: number; url: string }[] } | null> {
  const filtros = await obterFiltrosEmprego()
  if (!filtros.ativo || filtros.buscas.length === 0) return null
  const sql = db()
  const [l] = await sql`
    insert into configuracao (chave, valor) values ('linkedin_indice', '0')
    on conflict (chave) do update set valor = to_jsonb(((configuracao.valor)::text::int + 1))
    returning valor`
  const indice = Number(l.valor) % filtros.buscas.length
  const detalhes = await sql`
    select id, codigo from emprego
    where not descricao_completa and detalhe_tentativas < ${MAX_TENTATIVAS} and status <> 'descartada'
      and (detalhe_pedido_em is not null or status = 'quero' or encontrada_em > now() - interval '24 hours')
    order by detalhe_pedido_em desc nulls last, (status = 'quero') desc, encontrada_em desc
    limit 1`
  const filtrados = detalhes.filter(Boolean)
  if (filtrados.length) await sql`update emprego set detalhe_tentativas = detalhe_tentativas + 1 where id = any(${filtrados.map((d) => d.id)})`
  return {
    indice,
    url: urlBusca(filtros.buscas[indice]),
    detalhes: filtrados.map((d) => ({ id: Number(d.id), url: urlDetalhe(d.codigo as string) })),
  }
}

export interface ResultadoLeitura {
  encontradas: number
  novas: number
  erro: string | null
}

/** HTML de uma busca que a extensão leu. Grava as vagas novas. */
export async function receberBusca(html: string, indice: number | null, agora = new Date()): Promise<ResultadoLeitura> {
  const filtros = await obterFiltrosEmprego()
  const busca = indice != null ? filtros.buscas[indice] : undefined
  const sql = db()
  const nome = busca ? `${busca.termo} · ${busca.local}` : null
  const registrar = async (r: ResultadoLeitura) => {
    await sql`insert into execucao_linkedin (busca, encontradas, novas, erro) values (${nome}, ${r.encontradas}, ${r.novas}, ${r.erro})`
    await sql`delete from execucao_linkedin where em < now() - interval '14 days'`
    return r
  }
  if (ehBloqueio(html)) return registrar({ encontradas: 0, novas: 0, erro: 'O LinkedIn pediu login/verificação. A leitura do LinkedIn parou.' })
  const lidos = extrairEmpregos(html, busca)
  // Busca sem resultado nas últimas 24 h é normal; só é erro se a página não parece de vagas.
  if (lidos.length === 0) {
    const vazia = html.trim().length < 200 || /jobs-search|base-card|no results|nenhum resultado/i.test(html)
    return registrar({ encontradas: 0, novas: 0, erro: vazia ? null : 'Nenhuma vaga lida. O LinkedIn pode ter mudado a página.' })
  }
  const linhas = lidos.map((e) => ({
    fonte: 'linkedin',
    codigo: e.codigo,
    titulo: e.titulo.slice(0, 300),
    empresa: e.empresa,
    local: e.local,
    modalidade: e.modalidade,
    contrato: detectarContrato(e.titulo, ''),
    salario_texto: e.salarioTexto,
    url: e.url,
    candidatura_simplificada: e.simplificada,
    publicada_em: dataPublicacao(e, estimarPublicacao(e.publicadaTexto, agora), agora),
  }))
  const novas = await sql`insert into emprego ${sql(linhas)} on conflict (codigo) do nothing returning id`
  return registrar({ encontradas: lidos.length, novas: novas.length, erro: null })
}

/** Página de uma vaga: descrição inteira, nível, tipo de contrato e onde se candidatar. */
export async function receberDetalheEmprego(id: number, html: string): Promise<{ ok: boolean; motivo?: string }> {
  const sql = db()
  const [e] = await sql`select titulo from emprego where id = ${id}`
  if (!e) return { ok: false, motivo: 'vaga não encontrada' }
  if (ehBloqueio(html)) return { ok: false, motivo: 'bloqueio' }
  const d = extrairDetalhe(html)
  if (!d) return { ok: false, motivo: 'descrição não encontrada na página' }
  await sql`
    update emprego set
      descricao = ${d.descricao}, descricao_completa = true, detalhe_pedido_em = null, titulo_pt = null, descricao_pt = null,
      nivel = coalesce(${d.nivel}, nivel),
      contrato = coalesce(${detectarContrato(e.titulo as string, d.descricao, d.tipoEmprego)}, contrato),
      candidatura_url = ${d.candidaturaUrl},
      candidatura_simplificada = ${d.simplificada},
      email_contato = coalesce(${d.emails[0] ?? null}, email_contato),
      atualizada_em = now()
    where id = ${id}`
  await atualizarCandidatura(id)
  return { ok: true }
}

export async function pedirDetalheEmprego(id: number): Promise<boolean> {
  const r = await db()`update emprego set detalhe_pedido_em = now(), detalhe_tentativas = 0 where id = ${id} and not descricao_completa`
  return r.count > 0
}

// ---------- Fluxo de status ----------

type Mudanca = { ok: true; status: StatusEmprego } | { ok: false; motivo: 'nao_encontrada' | 'fora_do_fluxo' | 'ja_enviada' }

export async function mudarStatusEmprego(id: number, novo: StatusEmprego): Promise<Mudanca> {
  const sql = db()
  const [e] = await sql`select status from emprego where id = ${id}`
  if (!e) return { ok: false, motivo: 'nao_encontrada' }
  if (!PROXIMOS_EMPREGO[e.status as StatusEmprego].includes(novo)) return { ok: false, motivo: 'fora_do_fluxo' }
  await sql`update emprego set status = ${novo}, atualizada_em = now() where id = ${id}`
  if (novo === 'quero') {
    const filtros = await obterFiltrosEmprego()
    await sql`
      insert into candidatura (emprego_id, situacao, enviar_apos)
      values (${id}, 'preparando', now() + make_interval(mins => ${filtros.atrasoEnvio}))
      on conflict (emprego_id) do update set situacao = 'preparando', enviar_apos = excluded.enviar_apos, erro = null`
    await atualizarCandidatura(id)
  }
  if (novo === 'enviada') {
    // Você marcou que se candidatou (pelo site): o e-mail que estava na fila não sai mais.
    await sql`
      insert into candidatura (emprego_id, situacao, enviada_em) values (${id}, 'enviada', now())
      on conflict (emprego_id) do update set situacao = 'enviada', enviada_em = coalesce(candidatura.enviada_em, now())`
  }
  if (novo === 'descartada') await cancelarCandidatura(id)
  return { ok: true, status: novo }
}

/** Desfaz o último passo: Quero → Nova (cancela o envio se ainda não saiu), Enviada → Quero, Descartada → Nova. */
export async function voltarEmprego(id: number): Promise<Mudanca> {
  const sql = db()
  const [e] = await sql`select e.status, c.gmail_thread from emprego e left join candidatura c on c.emprego_id = e.id where e.id = ${id}`
  if (!e) return { ok: false, motivo: 'nao_encontrada' }
  const status = e.status as StatusEmprego
  if (status === 'nova') return { ok: false, motivo: 'fora_do_fluxo' }
  if (e.gmail_thread) return { ok: false, motivo: 'ja_enviada' }
  const anterior: StatusEmprego = status === 'enviada' ? 'quero' : 'nova'
  await sql`update emprego set status = ${anterior}, atualizada_em = now() where id = ${id}`
  if (anterior === 'nova') await sql`delete from candidatura where emprego_id = ${id}`
  else {
    await sql`update candidatura set situacao = 'preparando', enviada_em = null where emprego_id = ${id}`
    await atualizarCandidatura(id)
  }
  return { ok: true, status: anterior }
}

// ---------- Para o Claude ----------

/** Vagas que passam nos filtros, dos últimos 3 dias, sem análise e não descartadas. */
export async function listarEmpregosSemAnalise(filtros: FiltrosEmprego, limite: number): Promise<Emprego[]> {
  const linhas = await db().unsafe(
    `${SELECT} where a.emprego_id is null and e.status <> 'descartada' and e.encontrada_em > now() - interval '3 days'
       -- espera o texto completo (a lista do LinkedIn não traz descrição); desiste dele depois das tentativas ou de 12 h
       and (e.descricao_completa or e.status = 'quero' or e.detalhe_tentativas >= ${MAX_TENTATIVAS} or e.encontrada_em < now() - interval '12 hours')
     order by (e.status = 'quero') desc, e.descricao_completa desc, e.encontrada_em desc limit 400`,
  )
  return linhas
    .map((l) => paraEmprego(l, filtros))
    .filter((e) => e.combina || e.status === 'quero')
    .slice(0, limite)
}

export async function contarEmpregosSemAnalise(filtros: FiltrosEmprego): Promise<number> {
  return (await listarEmpregosSemAnalise(filtros, 1000)).length
}

/** Guarda a tradução feita pelo botão Traduzir. Se a descrição completa chegar depois, a tradução antiga some. */
export async function salvarTraducaoEmprego(id: number, titulo: string, descricao: string) {
  await db()`update emprego set titulo_pt = ${titulo}, descricao_pt = ${descricao} where id = ${id}`
}

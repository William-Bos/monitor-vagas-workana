// Proposta pronta (texto + mockups) que o Claude prepara para as vagas em "Interessa".
import { db } from './db.js'
import type { Mockup, Proposta } from './tipos.js'
import { detectarIdioma } from './idioma.js'
import { createHash } from 'node:crypto'

type Linha = Record<string, unknown>

export const MAX_MOCKUPS = 4
/** Regra do William: prazo nunca abaixo de 5 dias. */
export const PRAZO_MINIMO = 5
const MAX_HTML = 80_000

/** Identifica a versão do HTML do mockup: se o Claude refaz, a imagem guardada deixa de valer. */
export const hashMockup = (html: string) => createHash('sha1').update(html).digest('hex').slice(0, 16)

/** Liga cada mockup à imagem já guardada (se o HTML for o mesmo). */
function comPng(vagaId: number, mockups: Mockup[], pngs: Record<string, string> | null): Mockup[] {
  return mockups.map((m, i) => {
    const h = hashMockup(m.html)
    return pngs?.[i] === h ? { ...m, png: `/api/mockup?vaga=${vagaId}&i=${i}&h=${h}` } : m
  })
}

const PNGS = (alias: string) => db().unsafe(`(select jsonb_object_agg(m.indice::text, m.hash) from vaga_mockup_png m where m.vaga_id = ${alias}.vaga_id) as pngs`)

export function paraProposta(l: Linha): Proposta {
  return {
    texto: l.texto as string,
    textoPt: (l.texto_pt as string) ?? null,
    mockups: comPng(Number(l.vaga_id), (l.mockups as Mockup[]) ?? [], (l.pngs as Record<string, string>) ?? null),
    valorReais: l.valor_reais == null ? null : Number(l.valor_reais),
    prazoDias: l.prazo_dias == null ? null : Number(l.prazo_dias),
    horas: l.horas == null ? null : Number(l.horas),
    observacao: (l.observacao as string) ?? null,
    refazer: l.refazer === true,
    pedido: (l.pedido as string) ?? null,
    criadaEm: new Date(l.criada_em as string).toISOString(),
    envioIa: l.envio_ia_em == null ? null : l.preenchida_em == null ? 'fila' : 'preenchida',
  }
}

export interface NovaProposta {
  vagaId: number
  texto: string
  textoPt: string | null
  mockups: Mockup[]
  valorReais: number | null
  prazoDias: number | null
  horas: number | null
  observacao: string | null
}

export function validarProposta(a: Record<string, unknown>): NovaProposta | string {
  if (!Number.isInteger(a.vaga_id)) return 'vaga_id inválido'
  if (typeof a.proposta !== 'string' || a.proposta.trim().length < 40) return 'proposta (o texto) é obrigatória'
  const brutos = Array.isArray(a.mockups) ? a.mockups : []
  const mockups: Mockup[] = []
  for (const m of brutos.slice(0, MAX_MOCKUPS)) {
    if (!m || typeof m !== 'object') continue
    const { titulo, html, formato } = m as Record<string, unknown>
    if (typeof html !== 'string' || !/<\w/.test(html)) return 'cada mockup precisa de html'
    if (html.length > MAX_HTML) return `mockup grande demais (máx. ${MAX_HTML} caracteres): tire imagens embutidas`
    mockups.push({
      titulo: typeof titulo === 'string' && titulo.trim() ? titulo.trim().slice(0, 80) : `Tela ${mockups.length + 1}`,
      formato: formato === 'celular' ? 'celular' : 'desktop',
      html,
    })
  }
  if (!mockups.length) return 'mande pelo menos 1 mockup'
  const textoPt = typeof a.proposta_pt === 'string' && a.proposta_pt.trim().length >= 40 ? a.proposta_pt.trim().slice(0, 6000) : null
  if (!textoPt && detectarIdioma(a.proposta) !== 'pt') return 'a proposta não está em português: mande também proposta_pt (a mesma proposta em português, para o William ler)'
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null)
  return {
    vagaId: a.vaga_id as number,
    texto: a.proposta.trim().slice(0, 6000),
    textoPt: detectarIdioma(a.proposta) === 'pt' ? null : textoPt,
    mockups,
    valorReais: num(a.valor_reais),
    prazoDias: num(a.prazo_dias) == null ? null : Math.max(PRAZO_MINIMO, Math.round(a.prazo_dias as number)),
    horas: num(a.horas),
    observacao: typeof a.observacao === 'string' && a.observacao.trim() ? a.observacao.trim().slice(0, 1500) : null,
  }
}

/** Grava (ou troca) a proposta da vaga. Devolve false se a vaga não existe. */
export async function salvarProposta(p: NovaProposta): Promise<boolean> {
  const sql = db()
  const [v] = await sql`select id from vaga where id = ${p.vagaId}`
  if (!v) return false
  await sql`
    insert into vaga_proposta (vaga_id, texto, texto_pt, mockups, valor_reais, prazo_dias, horas, observacao, refazer, pedido, criada_em)
    values (${p.vagaId}, ${p.texto}, ${p.textoPt}, ${sql.json(p.mockups as never)}, ${p.valorReais}, ${p.prazoDias}, ${p.horas}, ${p.observacao}, false, null, now())
    on conflict (vaga_id) do update set texto = excluded.texto, texto_pt = excluded.texto_pt, mockups = excluded.mockups, valor_reais = excluded.valor_reais,
      prazo_dias = excluded.prazo_dias, horas = excluded.horas, observacao = excluded.observacao, refazer = false, pedido = null, criada_em = now(), envio_ia_em = null, preenchida_em = null`
  return true
}

export async function obterProposta(vagaId: number): Promise<Proposta | null> {
  const [l] = await db()`select p.*, ${PNGS('p')} from vaga_proposta p where p.vaga_id = ${vagaId}`
  return l ? paraProposta(l) : null
}

/** Botão "Pedir outra versão": marca para a próxima rodada refazer, com o que mudar. */
export async function pedirOutraVersao(vagaId: number, pedido: string): Promise<boolean> {
  const r = await db()`update vaga_proposta set refazer = true, pedido = ${pedido.trim().slice(0, 1000) || null} where vaga_id = ${vagaId}`
  return r.count > 0
}

/** Ids das vagas em "Interessa" sem proposta, ou com pedido de outra versão. */
export async function idsSemProposta(limite = 10): Promise<{ id: number; pedido: string | null; anterior: string | null }[]> {
  // a fila (vagas que ele mandou pelo Selecionar) vem primeiro, na ordem em que entraram
  const linhas = await db()`
    select v.id, p.pedido, p.texto,
      (select min(g.id) from proposta_grupo g where v.id = any(g.vaga_ids)) as fila
    from vaga v left join vaga_proposta p on p.vaga_id = v.id
    where v.status = 'interessa' and (p.vaga_id is null or p.refazer)
    order by fila nulls last, v.atualizada_em desc nulls last, v.id desc limit ${limite}`
  return linhas.map((l) => ({ id: Number(l.id), pedido: (l.pedido as string) ?? null, anterior: (l.texto as string) ?? null }))
}

/** Uma vaga só, com o pedido de outra versão se houver. */
export async function idDaVaga(id: number): Promise<{ id: number; pedido: string | null; anterior: string | null } | null> {
  const [l] = await db()`select v.id, p.pedido, p.texto from vaga v left join vaga_proposta p on p.vaga_id = v.id where v.id = ${id}`
  return l ? { id: Number(l.id), pedido: (l.pedido as string) ?? null, anterior: (l.texto as string) ?? null } : null
}

/** Tela Propostas: vagas com proposta (sem as descartadas) e as em Interessa que ainda esperam o Claude. */
export async function listarPropostas(): Promise<{ vagaId: number; status: string; proposta: Proposta | null }[]> {
  const linhas = await db()`
    select v.id as vaga_id_v, v.status, p.*, ${PNGS('p')} from vaga v left join vaga_proposta p on p.vaga_id = v.id
    where (p.vaga_id is not null and v.status <> 'descartada') or (p.vaga_id is null and v.status = 'interessa')
    order by p.criada_em desc nulls first, v.id desc limit 60`
  return linhas.map((l) => ({ vagaId: Number(l.vaga_id_v), status: l.status as string, proposta: l.texto == null ? null : paraProposta(l) }))
}

/** Pedido para colar/abrir no Claude: ele faz as propostas do grupo na hora. */
export const pedidoDoGrupo = (numero: number) =>
  `Faça as propostas do grupo ${numero} das minhas vagas da Workana. Use o conector "Vagas Workana": chame ler_criterios, depois listar_propostas_a_fazer com grupo ${numero}, ` +
  `e para cada vaga escreva a proposta (formato_da_proposta + portfolio), faça os anexos (como_fazer_mockup: escolha o tipo pela vaga; nem sempre é tela) e grave com registrar_proposta. Siga as regras que ler_criterios mandar.`

/** Cria o grupo e leva as vagas que ainda estão em Novas para Interessa. Devolve o número do grupo. */
export async function criarGrupo(ids: number[]): Promise<number | null> {
  const unicos = [...new Set(ids.filter((i) => Number.isInteger(i) && i > 0))].slice(0, 20)
  if (!unicos.length) return null
  return db().begin(async (tx) => {
    const existentes = await tx`select id, status from vaga where id in ${tx(unicos)} for update`
    if (!existentes.length) return null
    for (const v of existentes) {
      if (v.status !== 'nova') continue
      await tx`update vaga set status = 'interessa', atualizada_em = now() where id = ${v.id}`
      await tx`insert into evento_status (vaga_id, status) values (${v.id}, 'interessa')`
    }
    const validos = existentes.filter((v) => v.status !== 'descartada').map((v) => Number(v.id))
    if (!validos.length) return null
    const [g] = await tx`insert into proposta_grupo (vaga_ids) values (${validos}) returning id`
    return Number(g.id)
  })
}

/** Vagas do grupo que ainda não têm proposta (ou com pedido de outra versão). */
export async function idsDoGrupo(numero: number): Promise<{ id: number; pedido: string | null; anterior: string | null }[] | null> {
  const [g] = await db()`select vaga_ids from proposta_grupo where id = ${numero}`
  if (!g) return null
  const linhas = await db()`
    select v.id, p.pedido, p.texto from vaga v left join vaga_proposta p on p.vaga_id = v.id
    where v.id in ${db()((g.vaga_ids as string[]).map(Number))} and v.status <> 'descartada' and (p.vaga_id is null or p.refazer)
    order by v.id`
  return linhas.map((l) => ({ id: Number(l.id), pedido: (l.pedido as string) ?? null, anterior: (l.texto as string) ?? null }))
}

export interface GrupoResumo {
  numero: number
  total: number
  prontas: number
  criadoEm: string
  pedido: string
}

/** Últimos grupos com quantas propostas já ficaram prontas. */
/** Quantas vagas da fila (mandadas pelo Selecionar) ainda esperam proposta. */
export async function contarFila(): Promise<number> {
  const [l] = await db()`
    select count(*)::int as n from vaga v left join vaga_proposta p on p.vaga_id = v.id
    where v.status = 'interessa' and (p.vaga_id is null or p.refazer)
      and exists (select 1 from proposta_grupo g where v.id = any(g.vaga_ids))`
  return Number(l.n)
}

export async function listarGrupos(limite = 8): Promise<GrupoResumo[]> {
  const linhas = await db()`
    select g.id, g.criado_em, cardinality(g.vaga_ids) as total,
      (select count(*) from vaga_proposta p where p.vaga_id = any(g.vaga_ids) and not p.refazer)::int as prontas
    from proposta_grupo g order by g.id desc limit ${limite}`
  return linhas.map((l) => ({
    numero: Number(l.id),
    total: Number(l.total),
    prontas: Number(l.prontas),
    criadoEm: new Date(l.criado_em as string).toISOString(),
    pedido: pedidoDoGrupo(Number(l.id)),
  }))
}

/** Guarda o PNG do mockup que o navegador gerou. Só aceita se o mockup existe; o hash é calculado aqui. */
export async function salvarPng(vagaId: number, indice: number, png: Buffer): Promise<boolean> {
  const sql = db()
  const [p] = await sql`select mockups from vaga_proposta where vaga_id = ${vagaId}`
  const m = (p?.mockups as Mockup[] | undefined)?.[indice]
  if (!m) return false
  await sql`insert into vaga_mockup_png (vaga_id, indice, hash, png) values (${vagaId}, ${indice}, ${hashMockup(m.html)}, ${png})
    on conflict (vaga_id, indice) do update set hash = excluded.hash, png = excluded.png, criada_em = now()`
  return true
}

export async function lerPng(vagaId: number, indice: number): Promise<Buffer | null> {
  const [l] = await db()`select png from vaga_mockup_png where vaga_id = ${vagaId} and indice = ${indice}`
  return l ? (l.png as Buffer) : null
}

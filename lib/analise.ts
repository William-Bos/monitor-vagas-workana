// Análises e relatórios que o Claude grava pelo conector.
import { db } from './db.js'
import type { Analise, Relatorio, Traducao } from './tipos.js'

type Linha = Record<string, unknown>

export function paraAnalise(l: Linha): Analise | null {
  if (l.nota == null) return null
  return {
    nota: Number(l.nota),
    tipo: (l.analise_tipo as string) ?? null,
    esforcoHoras: l.esforco_horas == null ? null : Number(l.esforco_horas),
    precoSugerido: l.preco_sugerido == null ? null : Number(l.preco_sugerido),
    risco: (l.risco as string) ?? null,
    resumo: l.analise_resumo as string,
    pontosBons: (l.pontos_bons as string[]) ?? [],
    pontosRuins: (l.pontos_ruins as string[]) ?? [],
    perguntas: (l.perguntas as string[]) ?? [],
    solucao: (l.solucao as string) ?? null,
    obs: (l.obs as string) ?? null,
    etiquetas: (l.etiquetas as string[]) ?? [],
    rascunho: (l.rascunho as string) ?? null,
    criadaEm: new Date(l.analise_em as string).toISOString(),
  }
}

export function paraTraducao(l: Linha): Traducao | null {
  if (l.tr_titulo == null) return null
  return { idiomaOriginal: (l.tr_idioma as string) ?? null, titulo: l.tr_titulo as string, descricao: l.tr_descricao as string }
}

/** Colunas da análise com nomes que não batem com as da vaga (para usar num join). */
export const COLUNAS_ANALISE = `a.nota, a.tipo as analise_tipo, a.esforco_horas, a.preco_sugerido, a.risco,
  a.resumo as analise_resumo, a.obs, a.etiquetas, a.rascunho, a.criada_em as analise_em,
  a.pontos_bons, a.pontos_ruins, a.perguntas, a.solucao,
  t.idioma_original as tr_idioma, t.titulo as tr_titulo, t.descricao as tr_descricao,
  (pr.vaga_id is not null and not pr.refazer) as tem_proposta`

/** Joins para usar junto com COLUNAS_ANALISE. */
export const JUNTAR_ANALISE = `left join vaga_analise a on a.vaga_id = v.id left join vaga_traducao t on t.vaga_id = v.id left join vaga_proposta pr on pr.vaga_id = v.id`

export interface NovaAnalise {
  vagaId: number
  nota: number
  tipo?: string | null
  esforcoHoras?: number | null
  precoSugerido?: number | null
  risco?: string | null
  resumo: string
  obs?: string | null
  pontosBons?: string[]
  pontosRuins?: string[]
  perguntas?: string[]
  solucao?: string | null
  etiquetas?: string[]
  rascunho?: string | null
}

/** "Cliente Arriscado" → "cliente-arriscado", para filtrar sem se preocupar com grafia. */
export function normalizarEtiqueta(e: string): string {
  return e
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30)
}

// Aceita lista de verdade ou texto (JSON de lista, ou um item por linha): alguns clientes mandam como texto.
function comoLista(x: unknown): unknown[] {
  if (Array.isArray(x)) return x
  if (typeof x !== 'string' || !x.trim()) return []
  const t = x.trim()
  if (t.startsWith('[')) {
    try {
      const j = JSON.parse(t)
      if (Array.isArray(j)) return j
    } catch {
      /* segue como texto */
    }
  }
  return t.split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•✓✗?]|\d+[.)])\s*/, ''))
}

const listaTexto = (x: unknown) =>
  comoLista(x)
    .filter((t): t is string => typeof t === 'string' && t.trim() !== '')
    .map((t) => t.trim().slice(0, 300))
    .slice(0, 6)

export function validarAnalise(a: Partial<NovaAnalise>): NovaAnalise | string {
  if (!Number.isInteger(a.vagaId)) return 'vaga_id inválido'
  if (!Number.isInteger(a.nota) || a.nota! < 0 || a.nota! > 10) return 'nota precisa ser inteiro de 0 a 10'
  if (typeof a.resumo !== 'string' || !a.resumo.trim()) return 'resumo é obrigatório'
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null)
  const txt = (x: unknown, max: number) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : null)
  return {
    vagaId: a.vagaId!,
    nota: a.nota!,
    tipo: txt(a.tipo, 60),
    esforcoHoras: num(a.esforcoHoras),
    precoSugerido: num(a.precoSugerido),
    risco: txt(a.risco, 300),
    resumo: a.resumo.trim().slice(0, 600),
    obs: txt(a.obs, 4000),
    pontosBons: listaTexto(a.pontosBons),
    pontosRuins: listaTexto(a.pontosRuins),
    perguntas: listaTexto(a.perguntas),
    solucao: txt(a.solucao, 1000),
    etiquetas: [...new Set(comoLista(a.etiquetas).filter((e) => typeof e === 'string').map(normalizarEtiqueta).filter(Boolean))].slice(0, 8),
    rascunho: txt(a.rascunho, 6000),
  }
}

/** Grava (ou refaz) a análise. Devolve false se a vaga não existe. */
export async function salvarAnalise(a: NovaAnalise): Promise<boolean> {
  const sql = db()
  const [v] = await sql`select id from vaga where id = ${a.vagaId}`
  if (!v) return false
  await sql`insert into vaga_analise (vaga_id, nota, tipo, esforco_horas, preco_sugerido, risco, resumo, obs, etiquetas, rascunho,
      pontos_bons, pontos_ruins, perguntas, solucao)
    values (${a.vagaId}, ${a.nota}, ${a.tipo ?? null}, ${a.esforcoHoras ?? null}, ${a.precoSugerido ?? null},
            ${a.risco ?? null}, ${a.resumo}, ${a.obs ?? null}, ${a.etiquetas ?? []}, ${a.rascunho ?? null},
            ${a.pontosBons ?? []}, ${a.pontosRuins ?? []}, ${a.perguntas ?? []}, ${a.solucao ?? null})
    on conflict (vaga_id) do update set nota = excluded.nota, tipo = excluded.tipo, esforco_horas = excluded.esforco_horas,
      pontos_bons = excluded.pontos_bons, pontos_ruins = excluded.pontos_ruins, perguntas = excluded.perguntas,
      solucao = excluded.solucao,
      preco_sugerido = excluded.preco_sugerido, risco = excluded.risco, resumo = excluded.resumo,
      obs = excluded.obs, etiquetas = excluded.etiquetas,
      rascunho = coalesce(excluded.rascunho, vaga_analise.rascunho), criada_em = now()`
  return true
}

/** Acrescenta uma observação (e etiquetas) numa vaga que já tem análise. */
export async function anotar(vagaId: number, obs: string, etiquetas: string[]): Promise<'ok' | 'sem_analise'> {
  const novas = [...new Set(etiquetas.map(normalizarEtiqueta).filter(Boolean))]
  const [l] = await db()`update vaga_analise set
      obs = case when obs is null or obs = '' then ${obs.slice(0, 2000)} else left(obs || E'\n' || ${obs.slice(0, 2000)}, 4000) end,
      etiquetas = (select array(select distinct unnest(etiquetas || ${novas}::text[]) limit 8))
    where vaga_id = ${vagaId} returning vaga_id`
  return l ? 'ok' : 'sem_analise'
}

/** Grava a tradução (título e descrição em português) de uma vaga em outro idioma. */
export async function salvarTraducao(vagaId: number, titulo: string, descricao: string, idioma: string | null): Promise<boolean> {
  const sql = db()
  const [v] = await sql`select id from vaga where id = ${vagaId}`
  if (!v) return false
  await sql`insert into vaga_traducao (vaga_id, idioma_original, titulo, descricao)
    values (${vagaId}, ${idioma?.slice(0, 10) ?? null}, ${titulo.slice(0, 300)}, ${descricao.slice(0, 8000)})
    on conflict (vaga_id) do update set titulo = excluded.titulo, descricao = excluded.descricao,
      idioma_original = excluded.idioma_original, criada_em = now()`
  return true
}

export type AreaRelatorio = 'workana' | 'empregos'

export async function salvarRelatorio(r: { inicio: string | null; resumo: string; destaques: number[]; area?: AreaRelatorio }): Promise<number> {
  const [l] = await db()`insert into relatorio (inicio, resumo, destaques, area)
    values (${r.inicio}, ${r.resumo.slice(0, 4000)}, ${r.destaques.slice(0, 20)}, ${r.area ?? 'workana'}) returning id`
  return Number(l.id)
}

export async function ultimoRelatorio(area: AreaRelatorio = 'workana'): Promise<{ fim: string } | null> {
  const [l] = await db()`select fim from relatorio where area = ${area} order by fim desc limit 1`
  return l ? { fim: new Date(l.fim).toISOString() } : null
}

export async function listarRelatorios(limite = 30, area: AreaRelatorio = 'workana'): Promise<Relatorio[]> {
  const sql = db()
  const linhas = await sql`select * from relatorio where area = ${area} order by fim desc limit ${limite}`
  const ids = [...new Set(linhas.flatMap((l) => (l.destaques as string[]).map(Number)))]
  const vagas = !ids.length
    ? []
    : area === 'empregos'
      ? await sql`select e.id, e.titulo || coalesce(' · ' || e.empresa, '') as titulo, a.nota from emprego e left join emprego_analise a on a.emprego_id = e.id where e.id in ${sql(ids)}`
      : await sql`select v.id, coalesce(t.titulo, v.titulo) as titulo, a.nota from vaga v ${sql.unsafe(JUNTAR_ANALISE)} where v.id in ${sql(ids)}`
  const porId = new Map(vagas.map((v) => [Number(v.id), { id: Number(v.id), titulo: v.titulo as string, nota: v.nota == null ? null : Number(v.nota) }]))
  return linhas.map((l) => ({
    id: Number(l.id),
    inicio: l.inicio ? new Date(l.inicio).toISOString() : null,
    fim: new Date(l.fim).toISOString(),
    resumo: l.resumo as string,
    destaques: (l.destaques as string[]).map(Number).flatMap((id) => (porId.has(id) ? [porId.get(id)!] : [])),
    criadoEm: new Date(l.criado_em).toISOString(),
  }))
}

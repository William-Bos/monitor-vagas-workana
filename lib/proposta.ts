// Proposta pronta (texto + mockups) que o Claude prepara para as vagas em "Interessa".
import { db } from './db.js'
import type { Mockup, Proposta } from './tipos.js'

type Linha = Record<string, unknown>

export const MAX_MOCKUPS = 4
const MAX_HTML = 80_000

export function paraProposta(l: Linha): Proposta {
  return {
    texto: l.texto as string,
    mockups: (l.mockups as Mockup[]) ?? [],
    valorReais: l.valor_reais == null ? null : Number(l.valor_reais),
    prazoDias: l.prazo_dias == null ? null : Number(l.prazo_dias),
    horas: l.horas == null ? null : Number(l.horas),
    observacao: (l.observacao as string) ?? null,
    refazer: l.refazer === true,
    pedido: (l.pedido as string) ?? null,
    criadaEm: new Date(l.criada_em as string).toISOString(),
  }
}

export interface NovaProposta {
  vagaId: number
  texto: string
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
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null)
  return {
    vagaId: a.vaga_id as number,
    texto: a.proposta.trim().slice(0, 6000),
    mockups,
    valorReais: num(a.valor_reais),
    prazoDias: num(a.prazo_dias) == null ? null : Math.round(a.prazo_dias as number),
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
    insert into vaga_proposta (vaga_id, texto, mockups, valor_reais, prazo_dias, horas, observacao, refazer, pedido, criada_em)
    values (${p.vagaId}, ${p.texto}, ${sql.json(p.mockups as never)}, ${p.valorReais}, ${p.prazoDias}, ${p.horas}, ${p.observacao}, false, null, now())
    on conflict (vaga_id) do update set texto = excluded.texto, mockups = excluded.mockups, valor_reais = excluded.valor_reais,
      prazo_dias = excluded.prazo_dias, horas = excluded.horas, observacao = excluded.observacao, refazer = false, pedido = null, criada_em = now()`
  return true
}

export async function obterProposta(vagaId: number): Promise<Proposta | null> {
  const [l] = await db()`select * from vaga_proposta where vaga_id = ${vagaId}`
  return l ? paraProposta(l) : null
}

/** Botão "Pedir outra versão": marca para a próxima rodada refazer, com o que mudar. */
export async function pedirOutraVersao(vagaId: number, pedido: string): Promise<boolean> {
  const r = await db()`update vaga_proposta set refazer = true, pedido = ${pedido.trim().slice(0, 1000) || null} where vaga_id = ${vagaId}`
  return r.count > 0
}

/** Ids das vagas em "Interessa" sem proposta, ou com pedido de outra versão. */
export async function idsSemProposta(limite = 10): Promise<{ id: number; pedido: string | null; anterior: string | null }[]> {
  const linhas = await db()`
    select v.id, p.pedido, p.texto from vaga v left join vaga_proposta p on p.vaga_id = v.id
    where v.status = 'interessa' and (p.vaga_id is null or p.refazer)
    order by v.atualizada_em desc nulls last, v.id desc limit ${limite}`
  return linhas.map((l) => ({ id: Number(l.id), pedido: (l.pedido as string) ?? null, anterior: (l.texto as string) ?? null }))
}

/** Tela Propostas: vagas com proposta (sem as descartadas) e as em Interessa que ainda esperam o Claude. */
export async function listarPropostas(): Promise<{ vagaId: number; status: string; proposta: Proposta | null }[]> {
  const linhas = await db()`
    select v.id as vaga_id_v, v.status, p.* from vaga v left join vaga_proposta p on p.vaga_id = v.id
    where (p.vaga_id is not null and v.status <> 'descartada') or (p.vaga_id is null and v.status = 'interessa')
    order by p.criada_em desc nulls first, v.id desc limit 60`
  return linhas.map((l) => ({ vagaId: Number(l.vaga_id_v), status: l.status as string, proposta: l.texto == null ? null : paraProposta(l) }))
}

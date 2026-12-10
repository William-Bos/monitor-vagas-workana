// Envio com IA: o Claude no Chrome do William abre cada vaga na Workana e preenche a proposta; ele confere e clica Enviar.
import { db } from './db.js'
import { hashMockup } from './proposta.js'
import type { Mockup } from './tipos.js'

/** Endereço público do app (o Render preenche RENDER_EXTERNAL_URL). */
export const origemApp = () => (process.env.RENDER_EXTERNAL_URL || 'https://monitor-vagas-workana.onrender.com').replace(/\/$/, '')

/** Põe (ou tira) propostas prontas na fila de envio. Só entra vaga em Interessa com proposta pronta. */
export async function mudarFilaEnvio(ids: number[], entrar: boolean): Promise<number> {
  const unicos = [...new Set(ids.filter((i) => Number.isInteger(i) && i > 0))].slice(0, 50)
  if (!unicos.length) return 0
  const linhas = entrar
    ? await db()`
        update vaga_proposta p set envio_ia_em = now(), preenchida_em = null
        from vaga v where v.id = p.vaga_id and p.vaga_id in ${db()(unicos)} and v.status = 'interessa' and not p.refazer
        returning p.vaga_id`
    : await db()`update vaga_proposta set envio_ia_em = null, preenchida_em = null where vaga_id in ${db()(unicos)} returning vaga_id`
  return linhas.length
}

export interface ItemEnvio {
  vaga_id: number
  titulo: string
  url_workana: string
  proposta: string
  valor_reais: number | null
  prazo_dias: number | null
  imagens: { nome: string; url: string }[]
  imagens_faltando: number
}

/** O que o Claude no Chrome precisa para preencher cada uma, na ordem em que entraram. */
export async function listarEnvios(limite = 10): Promise<ItemEnvio[]> {
  const linhas = await db()`
    select v.id, v.titulo, v.url, p.texto, p.valor_reais, p.prazo_dias, p.mockups,
      (select jsonb_object_agg(m.indice::text, m.hash) from vaga_mockup_png m where m.vaga_id = v.id) as pngs
    from vaga_proposta p join vaga v on v.id = p.vaga_id
    where p.envio_ia_em is not null and p.preenchida_em is null and v.status = 'interessa' and not p.refazer
    order by p.envio_ia_em, v.id limit ${limite}`
  const origem = origemApp()
  return linhas.map((l) => {
    const mockups = (l.mockups as Mockup[]) ?? []
    const pngs = (l.pngs as Record<string, string> | null) ?? {}
    const imagens = mockups.flatMap((m, i) => {
      const h = hashMockup(m.html)
      return pngs[i] === h ? [{ nome: `${i + 1} - ${m.titulo}.png`, url: `${origem}/api/mockup?vaga=${l.id}&i=${i}&h=${h}` }] : []
    })
    return {
      vaga_id: Number(l.id),
      titulo: l.titulo as string,
      url_workana: l.url as string,
      proposta: l.texto as string,
      valor_reais: l.valor_reais == null ? null : Number(l.valor_reais),
      prazo_dias: l.prazo_dias == null ? null : Number(l.prazo_dias),
      imagens,
      imagens_faltando: mockups.length - imagens.length,
    }
  })
}

export async function contarEnvios(): Promise<{ naFila: number; preenchidas: number }> {
  const [l] = await db()`
    select count(*) filter (where p.preenchida_em is null)::int as fila, count(*) filter (where p.preenchida_em is not null)::int as preenchidas
    from vaga_proposta p join vaga v on v.id = p.vaga_id
    where p.envio_ia_em is not null and v.status = 'interessa' and not p.refazer`
  return { naFila: Number(l.fila), preenchidas: Number(l.preenchidas) }
}

/** O Claude preencheu o formulário: sai da fila (o William ainda clica Enviar). */
export async function marcarPreenchida(vagaId: number): Promise<boolean> {
  const r = await db()`update vaga_proposta set preenchida_em = now() where vaga_id = ${vagaId} and envio_ia_em is not null returning vaga_id`
  return r.length > 0
}

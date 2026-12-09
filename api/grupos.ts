import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { criarGrupo, listarGrupos, pedidoDoGrupo } from '../lib/proposta.js'

/** Grupos de vagas para o Claude fazer as propostas na hora. */
export const GET = protegido(async () => json({ grupos: await listarGrupos() }))

export const POST = protegido(async (req) => {
  const corpo = await corpoJson<{ ids?: unknown }>(req)
  const ids = Array.isArray(corpo?.ids) ? corpo.ids.filter((x): x is number => Number.isInteger(x)) : []
  const numero = await criarGrupo(ids)
  if (!numero) return erro('Nenhuma vaga válida no grupo', 400)
  return json({ numero, pedido: pedidoDoGrupo(numero) })
})

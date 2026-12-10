import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { contarFila, criarGrupo, listarGrupos, pedidoDoGrupo } from '../lib/proposta.js'

/** Fila de propostas (cada envio do Selecionar vira um grupo). */
export const GET = protegido(async () => {
  const [grupos, fila] = await Promise.all([listarGrupos(), contarFila()])
  return json({ grupos, fila })
})

export const POST = protegido(async (req) => {
  const corpo = await corpoJson<{ ids?: unknown }>(req)
  const ids = Array.isArray(corpo?.ids) ? corpo.ids.filter((x): x is number => Number.isInteger(x)) : []
  const numero = await criarGrupo(ids)
  if (!numero) return erro('Nenhuma vaga válida no grupo', 400)
  return json({ numero, pedido: pedidoDoGrupo(numero) })
})

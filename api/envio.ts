import { corpoJson, json, protegido } from '../lib/http.js'
import { contarEnvios, mudarFilaEnvio } from '../lib/envio.js'

/** Fila do envio com IA: quantas esperam o Claude no Chrome e quantas ele já preencheu. */
export const GET = protegido(async () => json(await contarEnvios()))

/** { ids, tirar? }: põe (ou tira) propostas prontas na fila de envio. */
export const POST = protegido(async (req) => {
  const corpo = await corpoJson<{ ids?: unknown; tirar?: boolean }>(req)
  const ids = Array.isArray(corpo?.ids) ? corpo.ids.filter((x): x is number => Number.isInteger(x)) : []
  const mudadas = await mudarFilaEnvio(ids, corpo?.tirar !== true)
  return json({ mudadas, ...(await contarEnvios()) })
})

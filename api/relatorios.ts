import { json, protegido } from '../lib/http.js'
import { listarRelatorios } from '../lib/analise.js'

/** ?area=empregos para os relatórios do app Empregos. */
export const GET = protegido(async (req) => {
  const area = new URL(req.url).searchParams.get('area') === 'empregos' ? 'empregos' : 'workana'
  return json({ relatorios: await listarRelatorios(50, area) })
})

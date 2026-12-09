import { json, protegido } from '../lib/http.js'
import { listarRelatorios } from '../lib/analise.js'

export const GET = protegido(async () => json({ relatorios: await listarRelatorios(50) }))

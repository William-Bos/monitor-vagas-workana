import { json, protegido } from '../lib/http.js'
import { NOVIDADES } from '../lib/novidades.js'

export const GET = protegido(async () => json({ novidades: NOVIDADES.slice(0, 10) }))

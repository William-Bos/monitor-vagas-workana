import { json, protegido } from '../lib/http.js'
import { obterFiltros } from '../lib/config.js'
import { calcularMetricas } from '../lib/metricas.js'

export const GET = protegido(async () => json(await calcularMetricas(await obterFiltros())))

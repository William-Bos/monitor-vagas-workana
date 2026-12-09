import { json, protegido } from '../lib/http.js'
import { obterFiltrosEmprego } from '../lib/empregos.js'
import { calcularMetricasEmprego } from '../lib/metricas-emprego.js'

export const GET = protegido(async () => json(await calcularMetricasEmprego(await obterFiltrosEmprego())))

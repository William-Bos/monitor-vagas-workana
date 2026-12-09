import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { obterFiltrosEmprego, salvarFiltrosEmprego } from '../lib/empregos.js'
import { validarFiltrosEmprego } from '../lib/filtros-emprego.js'
import type { FiltrosEmprego } from '../lib/tipos-emprego.js'

export const GET = protegido(async () => json(await obterFiltrosEmprego()))

export const PUT = protegido(async (req) => {
  const filtros = validarFiltrosEmprego(await corpoJson<Partial<FiltrosEmprego>>(req))
  if (!filtros) return erro('Ajustes inválidos', 400)
  await salvarFiltrosEmprego(filtros)
  return json(filtros)
})

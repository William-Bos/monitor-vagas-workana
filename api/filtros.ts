import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { obterFiltros, salvarFiltros } from '../lib/config.js'
import { validarFiltros } from '../lib/filtros.js'
import type { Filtros } from '../lib/tipos.js'

export const GET = protegido(async () => json(await obterFiltros()))

export const PUT = protegido(async (req) => {
  const filtros = validarFiltros(await corpoJson<Partial<Filtros>>(req))
  if (!filtros) return erro('Filtros inválidos', 400)
  await salvarFiltros(filtros)
  return json(filtros)
})

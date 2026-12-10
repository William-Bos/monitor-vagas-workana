import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { apagarBusca, criarBusca, listarBuscas, mudarStatusEmpresa, validarBusca } from '../lib/prospeccao.js'
import { STATUS_EMPRESA, pedidoProspeccao, type StatusEmpresa } from '../lib/tipos-prospeccao.js'

/** Buscas de clientes locais com as empresas que o Claude gravou. */
export const GET = protegido(async () => json({ buscas: await listarBuscas() }))

/** Nova busca (cidade, ramo, quantidade): volta o pedido pronto para o Claude. */
export const POST = protegido(async (req) => {
  const b = validarBusca(await corpoJson<Record<string, unknown>>(req))
  if (typeof b === 'string') return erro(b, 400)
  const busca = await criarBusca(b)
  return json({ busca, pedido: pedidoProspeccao(busca) }, 201)
})

/** Muda a etapa de uma empresa: { empresa, status }. */
export const PATCH = protegido(async (req) => {
  const c = await corpoJson<{ empresa?: unknown; status?: unknown }>(req)
  const id = Number(c?.empresa)
  if (!Number.isInteger(id) || !STATUS_EMPRESA.includes(c?.status as StatusEmpresa)) return erro('Pedido inválido', 400)
  return (await mudarStatusEmpresa(id, c!.status as StatusEmpresa)) ? json({ ok: true }) : erro('Empresa não encontrada', 404)
})

/** Apaga uma busca e as empresas dela: ?busca=ID. */
export const DELETE = protegido(async (req) => {
  const id = Number(new URL(req.url).searchParams.get('busca'))
  if (!Number.isInteger(id)) return erro('Pedido inválido', 400)
  return (await apagarBusca(id)) ? json({ ok: true }) : erro('Busca não encontrada', 404)
})

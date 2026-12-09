import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { obterFiltros } from '../lib/config.js'
import { mudarStatus, obterVaga } from '../lib/vagas.js'
import { montarPrompt } from '../lib/prompt.js'
import { STATUS, type Status } from '../lib/tipos.js'

function idDe(req: Request): number | null {
  const id = Number(new URL(req.url).searchParams.get('id'))
  return Number.isInteger(id) && id > 0 ? id : null
}

export const GET = protegido(async (req) => {
  const id = idDe(req)
  if (!id) return erro('id inválido', 400)
  const filtros = await obterFiltros()
  const vaga = await obterVaga(id, filtros)
  if (!vaga) return erro('Vaga não encontrada', 404)
  return json({ vaga, prompt: montarPrompt(vaga, filtros.perfil) })
})

export const PATCH = protegido(async (req) => {
  const id = idDe(req)
  const corpo = await corpoJson<{ status?: string }>(req)
  if (!id || !STATUS.includes(corpo?.status as Status)) return erro('Dados inválidos', 400)
  if (!(await mudarStatus(id, corpo!.status as Status))) return erro('Vaga não encontrada', 404)
  return json({ ok: true })
})

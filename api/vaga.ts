import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { obterFiltros } from '../lib/config.js'
import { mudarStatus, obterVaga, voltarStatus } from '../lib/vagas.js'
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

/** { status } leva um passo para a frente; { voltar: true } desfaz o último passo. */
export const PATCH = protegido(async (req) => {
  const id = idDe(req)
  const corpo = await corpoJson<{ status?: string; voltar?: boolean }>(req)
  if (!id || !corpo) return erro('Dados inválidos', 400)
  let r
  if (corpo.voltar === true) r = await voltarStatus(id)
  else if (STATUS.includes(corpo.status as Status)) r = await mudarStatus(id, corpo.status as Status)
  else return erro('Dados inválidos', 400)
  if (!r.ok) return r.motivo === 'nao_encontrada' ? erro('Vaga não encontrada', 404) : erro('Essa mudança não faz parte do fluxo', 409)
  return json({ ok: true, status: r.status })
})

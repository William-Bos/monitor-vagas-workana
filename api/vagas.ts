import { json, protegido } from '../lib/http.js'
import { obterFiltros } from '../lib/config.js'
import { contarPorStatus, listarVagas, ultimaExecucao } from '../lib/vagas.js'
import { STATUS, type Status } from '../lib/tipos.js'

export const GET = protegido(async (req) => {
  const p = new URL(req.url).searchParams
  const status = STATUS.includes(p.get('status') as Status) ? (p.get('status') as Status) : null
  const filtros = await obterFiltros()
  const [vagas, execucao, contagem] = await Promise.all([listarVagas(filtros, status), ultimaExecucao(), contarPorStatus()])
  // Vaga em Interessa que já tem proposta pronta passa para a etapa Propostas.
  return json({ vagas: status === 'interessa' ? vagas.filter((v) => !v.temProposta) : vagas, execucao, contagem })
})

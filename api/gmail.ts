// Rota do script do Gmail (Google Apps Script na conta do William).
// GET: o que enviar e quais conversas olhar. POST: como foram os envios e as respostas que chegaram.
import { corpoJson, erro, json } from '../lib/http.js'
import { protegidoPorChave } from '../lib/chave.js'
import { obterChaveGmail } from '../lib/config.js'
import { obterFiltrosEmprego } from '../lib/empregos.js'
import {
  conversasParaAcompanhar, empresasCandidatadas, enviosPendentes, receberRespostas, registrarContatoGmail, registrarEnvios, type RespostaRecebida,
} from '../lib/candidaturas.js'

const proteger = (rota: (req: Request) => Promise<Response>) => protegidoPorChave(obterChaveGmail, 'do Gmail', rota)

export const GET = proteger(async () => {
  await registrarContatoGmail()
  const filtros = await obterFiltrosEmprego()
  const [enviar, acompanhar, empresas] = await Promise.all([enviosPendentes(filtros.nome), conversasParaAcompanhar(), empresasCandidatadas()])
  return json({ enviar, acompanhar, empresas })
})

export const POST = proteger(async (req) => {
  const corpo = await corpoJson<{ envios?: { id: number; thread?: string; erro?: string }[]; respostas?: RespostaRecebida[] }>(req)
  if (!corpo) return erro('JSON inválido', 400)
  const enviadas = Array.isArray(corpo.envios) ? await registrarEnvios(corpo.envios) : 0
  const respostas = Array.isArray(corpo.respostas) ? await receberRespostas(corpo.respostas) : 0
  return json({ ok: true, enviadas, respostas })
})

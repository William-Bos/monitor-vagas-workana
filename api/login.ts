import { aberto, corpoJson, erro, json } from '../lib/http.js'
import { bloqueado, cookieSessao, criarToken, ipDe, registrarTentativa, senhaConfere } from '../lib/sessao.js'

export const POST = aberto(async (req) => {
  const ip = ipDe(req)
  if (await bloqueado(ip)) return erro('Muitas tentativas. Espere 15 minutos.', 429)
  const corpo = await corpoJson<{ senha?: string }>(req)
  const ok = typeof corpo?.senha === 'string' && senhaConfere(corpo.senha)
  await registrarTentativa(ip, ok)
  if (!ok) return erro('Senha errada', 401)
  return json({ ok: true }, 200, { 'Set-Cookie': cookieSessao(req, await criarToken()) })
})

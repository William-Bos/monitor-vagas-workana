import { json, protegido } from '../lib/http.js'
import { conectado, desconectarTudo } from '../lib/oauth.js'

/** Endereço para colar no Claude e se ele já entrou alguma vez. */
export const GET = protegido(async (req) => json({ url: `${new URL(req.url).origin}/mcp`, ...(await conectado()) }))

/** Desconecta o Claude (ele terá de entrar de novo com a senha). */
export const POST = protegido(async () => {
  await desconectarTudo()
  return json({ ok: true })
})

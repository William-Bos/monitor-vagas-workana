import { json } from '../lib/http.js'
import { cookieSessao } from '../lib/sessao.js'

export async function POST(req: Request) {
  return json({ ok: true }, 200, { 'Set-Cookie': cookieSessao(req, null) })
}

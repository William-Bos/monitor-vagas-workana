import { erro, json, protegido } from '../lib/http.js'
import { lerPng, salvarPng } from '../lib/proposta.js'

const MAX_PNG = 6_000_000

const numero = (x: string | null) => (x != null && /^\d+$/.test(x) ? Number(x) : null)

/** Imagem do mockup já gerada. O endereço muda quando o mockup muda (h=...), então pode ficar no cache. */
export const GET = protegido(async (req) => {
  const q = new URL(req.url).searchParams
  const vaga = numero(q.get('vaga'))
  const i = numero(q.get('i'))
  if (vaga == null || i == null) return erro('Pedido inválido', 400)
  const png = await lerPng(vaga, i)
  if (!png) return erro('Ainda não gerada', 404)
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=31536000, immutable' } })
})

/** O navegador manda o PNG que gerou (corpo = bytes da imagem). */
export const POST = protegido(async (req) => {
  const q = new URL(req.url).searchParams
  const vaga = numero(q.get('vaga'))
  const i = numero(q.get('i'))
  if (vaga == null || i == null) return erro('Pedido inválido', 400)
  const bytes = Buffer.from(await req.arrayBuffer())
  if (bytes.length < 100 || bytes.length > MAX_PNG || bytes.readUInt32BE(0) !== 0x89504e47) return erro('Imagem inválida', 400)
  return (await salvarPng(vaga, i, bytes)) ? json({ ok: true }) : erro('Mockup não encontrado', 404)
})

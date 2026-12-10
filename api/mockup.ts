import { aberto, erro, json, protegido } from '../lib/http.js'
import { hashMockup, lerPng, salvarPng } from '../lib/proposta.js'
import { db } from '../lib/db.js'

const MAX_PNG = 6_000_000

const numero = (x: string | null) => (x != null && /^\d+$/.test(x) ? Number(x) : null)

/**
 * Imagem do mockup já gerada. O endereço leva o hash do mockup (h=...): quem tem o link inteiro abre a imagem sem login,
 * de qualquer site (o Claude do Chrome baixa de dentro da página da Workana para anexar na proposta). Muda quando o mockup muda.
 */
export const GET = aberto(async (req) => {
  const q = new URL(req.url).searchParams
  const vaga = numero(q.get('vaga'))
  const i = numero(q.get('i'))
  const h = q.get('h')
  if (vaga == null || i == null || !h || !/^[0-9a-f]{16}$/.test(h)) return erro('Pedido inválido', 400)
  const [p] = await db()`select mockups from vaga_proposta where vaga_id = ${vaga}`
  const m = (p?.mockups as { html: string }[] | undefined)?.[i]
  if (!m || hashMockup(m.html) !== h) return erro('Imagem não encontrada', 404)
  const png = await lerPng(vaga, i)
  if (!png) return erro('Ainda não gerada', 404)
  return new Response(new Uint8Array(png), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*' },
  })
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

import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { obterVapid } from '../lib/config.js'
import { avisarTodos, removerInscricao, salvarInscricao, type Inscricao } from '../lib/push.js'

/** Chave pública que o navegador precisa para se inscrever. */
export const GET = protegido(async () => json({ chavePublica: (await obterVapid()).publicKey }))

export const POST = protegido(async (req) => {
  const i = await corpoJson<Inscricao & { teste?: boolean }>(req)
  if (i?.teste) {
    const enviados = await avisarTodos({ titulo: 'Teste do monitor de vagas', corpo: 'Se você viu isto, os avisos estão funcionando.', url: '/' })
    return json({ enviados })
  }
  if (!i?.endpoint?.startsWith('https://') || !i.keys?.p256dh || !i.keys?.auth) return erro('Inscrição inválida', 400)
  await salvarInscricao(i)
  return json({ ok: true })
})

export const DELETE = protegido(async (req) => {
  const i = await corpoJson<{ endpoint?: string }>(req)
  if (i?.endpoint) await removerInscricao(i.endpoint)
  return json({ ok: true })
})

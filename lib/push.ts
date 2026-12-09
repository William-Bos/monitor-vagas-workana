import * as webpush from 'web-push'
import { db } from './db.js'
import { obterVapid } from './config.js'

export interface Aviso {
  titulo: string
  corpo: string
  /** Caminho que abre ao tocar na notificação. */
  url: string
  tag?: string
}

export interface Inscricao {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export async function salvarInscricao(i: Inscricao) {
  await db()`insert into inscricao_push (endpoint, p256dh, auth) values (${i.endpoint}, ${i.keys.p256dh}, ${i.keys.auth})
             on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`
}

export async function removerInscricao(endpoint: string) {
  await db()`delete from inscricao_push where endpoint = ${endpoint}`
}

export type Enviar = (inscricao: Inscricao, conteudo: string) => Promise<unknown>

/** Manda o aviso para todos os aparelhos inscritos. Aparelhos que saíram (404/410) são apagados. */
export async function avisarTodos(aviso: Aviso, enviar?: Enviar): Promise<number> {
  const sql = db()
  const inscricoes = await sql`select endpoint, p256dh, auth from inscricao_push`
  if (inscricoes.length === 0) return 0
  if (!enviar) {
    const vapid = await obterVapid()
    const assunto = process.env.APP_URL?.startsWith('https://') ? process.env.APP_URL : 'mailto:avisos@monitor-vagas.dev'
    webpush.setVapidDetails(assunto, vapid.publicKey, vapid.privateKey)
    enviar = (i, c) => webpush.sendNotification(i, c, { TTL: 6 * 3600, urgency: 'high' })
  }
  let enviados = 0
  for (const linha of inscricoes) {
    const inscricao = { endpoint: linha.endpoint, keys: { p256dh: linha.p256dh, auth: linha.auth } }
    try {
      await enviar(inscricao, JSON.stringify(aviso))
      enviados++
    } catch (e) {
      const codigo = (e as { statusCode?: number }).statusCode
      if (codigo === 404 || codigo === 410) await removerInscricao(linha.endpoint)
      else console.error(`Falha no push (${codigo ?? 'sem código'}): ${(e as Error).message}`)
    }
  }
  return enviados
}

// Servidor único: entrega o app (pasta dist) e as rotas /api. É o que roda no Render.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as login from '../api/login.js'
import * as sair from '../api/sair.js'
import * as vagas from '../api/vagas.js'
import * as vaga from '../api/vaga.js'
import * as novidades from '../api/novidades.js'
import { avisarNovidade } from '../lib/novidades.js'
import { infoDb, testarDb, vigiarDb } from '../lib/db.js'
import * as filtros from '../api/filtros.js'
import * as push from '../api/push.js'
import * as receber from '../api/receber.js'
import * as chaveExtensao from '../api/chave-extensao.js'
import * as diagnostico from '../api/diagnostico.js'
import * as metricas from '../api/metricas.js'
import * as relatorios from '../api/relatorios.js'
import * as propostas from '../api/propostas.js'
import * as mockup from '../api/mockup.js'
import * as grupos from '../api/grupos.js'
import * as envio from '../api/envio.js'
import * as conectorClaude from '../api/conector.js'
import * as empregos from '../api/empregos.js'
import * as empregosFiltros from '../api/empregos-filtros.js'
import * as receberEmpregos from '../api/receber-empregos.js'
import * as gmail from '../api/gmail.js'
import * as chaveGmail from '../api/chave-gmail.js'
import * as curriculo from '../api/curriculo.js'
import * as empregosMetricas from '../api/empregos-metricas.js'
import * as prospeccao from '../api/prospeccao.js'
import { mcp } from '../conector/mcp.js'
import { autorizar, metadadosAutorizacao, metadadosRecurso, registrar, token } from '../conector/oauth.js'

type Rota = (req: Request) => Promise<Response> | Response
const ROTAS: Record<string, Record<string, Rota>> = {
  login, sair, vagas, vaga, filtros, push, receber, 'chave-extensao': chaveExtensao, diagnostico, metricas, relatorios, propostas, mockup, grupos, envio, conector: conectorClaude, novidades,
  empregos, 'empregos-filtros': empregosFiltros, 'receber-empregos': receberEmpregos, gmail, 'chave-gmail': chaveGmail, curriculo, 'empregos-metricas': empregosMetricas, prospeccao,
}

const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const PORTA = Number(process.env.PORT ?? 3001)
const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.ico': 'image/x-icon',
}
const SEGURANCA = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' }

/** Converte o pedido do Node num Request padrão. Atrás do proxy do Render o protocolo vem em x-forwarded-proto. */
async function paraRequest(req: IncomingMessage): Promise<Request> {
  const protocolo = String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0]
  const url = new URL(req.url ?? '/', `${protocolo}://${req.headers.host ?? 'localhost'}`)
  const partes: Buffer[] = []
  for await (const p of req) partes.push(p as Buffer)
  const cabecalhos = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) cabecalhos.set(k, Array.isArray(v) ? v.join(', ') : v)
  return new Request(url, { method: req.method, headers: cabecalhos, body: partes.length ? Buffer.concat(partes) : undefined })
}

/** Rotas do conector do Claude (fora de /api porque os endereços são fixos pelo padrão OAuth/MCP). */
const CONECTOR: Record<string, Record<string, Rota>> = {
  '/mcp': { POST: mcp, GET: mcp, DELETE: mcp },
  '/.well-known/oauth-protected-resource': { GET: metadadosRecurso },
  '/.well-known/oauth-protected-resource/mcp': { GET: metadadosRecurso },
  '/.well-known/oauth-authorization-server': { GET: metadadosAutorizacao },
  '/.well-known/oauth-authorization-server/mcp': { GET: metadadosAutorizacao },
  '/oauth/register': { POST: registrar },
  '/oauth/authorize': { GET: autorizar, POST: autorizar },
  '/oauth/token': { POST: token },
}

async function api(nome: string, req: IncomingMessage, res: ServerResponse) {
  return responder(ROTAS[nome], req, res)
}

async function responder(modulo: Record<string, Rota> | undefined, req: IncomingMessage, res: ServerResponse) {
  const rota = modulo?.[req.method ?? 'GET']
  if (!modulo) return res.writeHead(404, SEGURANCA).end()
  if (!rota) return res.writeHead(405, SEGURANCA).end()
  const resposta = await rota(await paraRequest(req))
  const cabecalhos: Record<string, string | string[]> = { ...SEGURANCA }
  resposta.headers.forEach((v, k) => (cabecalhos[k] = v))
  const cookies = resposta.headers.getSetCookie()
  if (cookies.length) cabecalhos['set-cookie'] = cookies
  res.writeHead(resposta.status, cabecalhos)
  res.end(Buffer.from(await resposta.arrayBuffer()))
}

async function arquivo(caminho: string, res: ServerResponse) {
  const seguro = normalize(decodeURIComponent(caminho)).replace(/^(\.\.[/\\])+/, '')
  let alvo = join(DIST, seguro)
  if (!alvo.startsWith(DIST)) return res.writeHead(400).end()
  const existe = await stat(alvo).then((s) => s.isFile()).catch(() => false)
  if (!existe) alvo = join(DIST, 'index.html') // rotas do app (SPA)
  const cache =
    alvo.includes(`${DIST}assets`) ? 'public, max-age=31536000, immutable'
    : alvo.endsWith('sw.js') || alvo.endsWith('.html') ? 'no-cache' : 'public, max-age=3600'
  res.writeHead(200, { ...SEGURANCA, 'Content-Type': TIPOS[extname(alvo)] ?? 'application/octet-stream', 'Cache-Control': cache })
  res.end(await readFile(alvo))
}

createServer(async (req, res) => {
  try {
    const caminho = new URL(req.url ?? '/', 'http://x').pathname
    if (caminho === '/saude/banco') {
      const ok = await testarDb()
      const info = ok ? await infoDb().catch(() => '') : ''
      return res.writeHead(ok ? 200 : 503).end(ok ? `banco ok · ${info}` : 'banco sem resposta (conexões reabertas)')
    }
    if (caminho === '/saude') return res.writeHead(200).end(`ok ${(process.env.RENDER_GIT_COMMIT ?? 'local').slice(0, 7)}`)
    if (caminho.startsWith('/api/')) return await api(caminho.slice(5), req, res)
    if (CONECTOR[caminho]) return await responder(CONECTOR[caminho], req, res)
    return await arquivo(caminho, res)
  } catch (e) {
    console.error(e)
    if (!res.headersSent) res.writeHead(500)
    res.end()
  }
}).listen(PORTA, () => {
  console.log(`Servidor em http://localhost:${PORTA}`)
  if (process.env.DATABASE_URL) vigiarDb()
  if (process.env.DATABASE_URL) avisarNovidade().catch((e) => console.warn('Aviso de novidade falhou:', e))
})

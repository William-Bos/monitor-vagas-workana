// Servidor OAuth mínimo para o conector do Claude: registro dinâmico de cliente,
// código com PKCE (S256) e tokens guardados só como hash.
import { createHash, randomBytes } from 'node:crypto'
import { db } from './db.js'

export const ACESSO_SEG = 3600
export const RENOVACAO_DIAS = 60
const CODIGO_SEG = 300

const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const aleatorio = (n = 32) => randomBytes(n).toString('base64url')

/** Só aceita voltar para o Claude (web/app) ou para o próprio computador (Claude Code). */
export function redirectPermitido(uri: string): boolean {
  try {
    const u = new URL(uri)
    if (u.protocol === 'https:' && ['claude.ai', 'claude.com'].includes(u.hostname)) return true
    return u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname)
  } catch {
    return false
  }
}

/** Compara redirect ignorando a porta quando é loopback (o Claude Code usa porta variável). */
function mesmoRedirect(registrado: string, pedido: string): boolean {
  if (registrado === pedido) return true
  try {
    const a = new URL(registrado)
    const b = new URL(pedido)
    const loop = (u: URL) => u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname)
    return loop(a) && loop(b) && a.hostname === b.hostname && a.pathname === b.pathname
  } catch {
    return false
  }
}

export async function registrarCliente(nome: string | null, redirectUris: string[]): Promise<string | null> {
  if (redirectUris.length === 0 || redirectUris.length > 10 || !redirectUris.every(redirectPermitido)) return null
  const id = `cli_${aleatorio(18)}`
  const sql = db()
  await sql`insert into oauth_cliente (id, nome, redirect_uris) values (${id}, ${nome?.slice(0, 100) ?? null}, ${redirectUris})`
  await sql`delete from oauth_cliente c where criado_em < now() - interval '1 day'
            and not exists (select 1 from oauth_token t where t.cliente_id = c.id)`
  return id
}

export async function clienteAceita(clienteId: string, redirectUri: string): Promise<boolean> {
  const [c] = await db()`select redirect_uris from oauth_cliente where id = ${clienteId}`
  return Boolean(c && (c.redirect_uris as string[]).some((r) => mesmoRedirect(r, redirectUri)))
}

export async function criarCodigo(clienteId: string, redirectUri: string, desafio: string): Promise<string> {
  const codigo = aleatorio()
  await db()`insert into oauth_codigo (codigo_hash, cliente_id, redirect_uri, desafio, expira_em)
             values (${hash(codigo)}, ${clienteId}, ${redirectUri}, ${desafio}, now() + make_interval(secs => ${CODIGO_SEG}))`
  return codigo
}

export interface Tokens {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  refresh_token: string
}

async function emitir(clienteId: string): Promise<Tokens> {
  const acesso = aleatorio()
  const renovacao = aleatorio()
  const sql = db()
  await sql`insert into oauth_token (token_hash, tipo, cliente_id, expira_em) values
    (${hash(acesso)}, 'acesso', ${clienteId}, now() + make_interval(secs => ${ACESSO_SEG})),
    (${hash(renovacao)}, 'renovacao', ${clienteId}, now() + make_interval(days => ${RENOVACAO_DIAS}))`
  await sql`delete from oauth_token where expira_em < now()`
  return { access_token: acesso, token_type: 'Bearer', expires_in: ACESSO_SEG, refresh_token: renovacao }
}

/** Troca o código (uma vez só) conferindo cliente, redirect e PKCE. */
export async function trocarCodigo(codigo: string, clienteId: string, redirectUri: string, verificador: string): Promise<Tokens | null> {
  const [c] = await db()`delete from oauth_codigo where codigo_hash = ${hash(codigo)} returning *`
  if (!c || new Date(c.expira_em) < new Date()) return null
  if (c.cliente_id !== clienteId || !mesmoRedirect(c.redirect_uri, redirectUri)) return null
  const calculado = createHash('sha256').update(verificador).digest('base64url')
  if (calculado !== c.desafio) return null
  return emitir(clienteId)
}

/** Renova girando o token de renovação (o antigo deixa de valer). */
export async function renovar(token: string, clienteId: string | null): Promise<Tokens | null> {
  const [t] = await db()`delete from oauth_token where token_hash = ${hash(token)} and tipo = 'renovacao' returning *`
  if (!t || new Date(t.expira_em) < new Date()) return null
  if (clienteId && t.cliente_id !== clienteId) return null
  return emitir(t.cliente_id)
}

export async function acessoValido(token: string | null | undefined): Promise<boolean> {
  if (!token) return false
  const [t] = await db()`select 1 from oauth_token where token_hash = ${hash(token)} and tipo = 'acesso' and expira_em > now()`
  return Boolean(t)
}

/** Desliga o Claude: apaga todos os tokens (ele precisa entrar de novo com a senha). */
export async function desconectarTudo() {
  await db()`delete from oauth_token`
}

export async function conectado(): Promise<{ ultimoUso: string | null }> {
  const [r] = await db()`select max(criado_em) as ultimo from oauth_token`
  return { ultimoUso: r?.ultimo ? new Date(r.ultimo).toISOString() : null }
}

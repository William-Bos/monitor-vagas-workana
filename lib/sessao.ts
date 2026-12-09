import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { db } from './db.js'
import { obterSegredoSessao } from './config.js'

export const COOKIE = 'sessao'
export const DURACAO_DIAS = 30
export const TAMANHO_MINIMO_SENHA = 12
const LIMITE_POR_IP = 5
const LIMITE_GERAL = 20
const JANELA_MIN = 15

function sha256(s: string): Buffer {
  return createHash('sha256').update(s).digest()
}

export function senhaConfigurada(): string {
  const senha = process.env.APP_SENHA ?? ''
  if (senha.length < TAMANHO_MINIMO_SENHA) {
    throw new Error(`APP_SENHA precisa ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres`)
  }
  return senha
}

/** Compara em tempo constante para não vazar nada pelo tempo de resposta. */
export function senhaConfere(tentativa: string): boolean {
  return timingSafeEqual(sha256(tentativa), sha256(senhaConfigurada()))
}

/** A chave depende da senha: trocar APP_SENHA derruba todas as sessões abertas. */
async function chave(): Promise<Buffer> {
  return sha256((await obterSegredoSessao()) + ':' + senhaConfigurada())
}

export async function criarToken(agora = Date.now()): Promise<string> {
  const corpo = Buffer.from(JSON.stringify({ exp: agora + DURACAO_DIAS * 86400_000 })).toString('base64url')
  const assinatura = createHmac('sha256', await chave()).update(corpo).digest('base64url')
  return `${corpo}.${assinatura}`
}

export async function tokenValido(token: string | undefined, agora = Date.now()): Promise<boolean> {
  if (!token) return false
  const [corpo, assinatura] = token.split('.')
  if (!corpo || !assinatura) return false
  const esperada = createHmac('sha256', await chave()).update(corpo).digest()
  const recebida = Buffer.from(assinatura, 'base64url')
  if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) return false
  try {
    const { exp } = JSON.parse(Buffer.from(corpo, 'base64url').toString())
    return typeof exp === 'number' && exp > agora
  } catch {
    return false
  }
}

export function lerCookie(req: Request, nome = COOKIE): string | undefined {
  const cabecalho = req.headers.get('cookie') ?? ''
  for (const parte of cabecalho.split(';')) {
    const [k, ...v] = parte.trim().split('=')
    if (k === nome) return decodeURIComponent(v.join('='))
  }
  return undefined
}

export function cookieSessao(req: Request, token: string | null): string {
  const seguro = new URL(req.url).protocol === 'https:' ? '; Secure' : ''
  const idade = token ? DURACAO_DIAS * 86400 : 0
  return `${COOKIE}=${token ?? ''}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${idade}${seguro}`
}

export function ipDe(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'local'
}

/** Bloqueia depois de 5 erros do mesmo IP (ou 20 no total) em 15 minutos. */
export async function bloqueado(ip: string): Promise<boolean> {
  const sql = db()
  const [r] = await sql`
    select count(*) filter (where ip = ${ip})::int as do_ip, count(*)::int as geral
    from tentativa_login
    where not sucesso and em > now() - make_interval(mins => ${JANELA_MIN})`
  return r.do_ip >= LIMITE_POR_IP || r.geral >= LIMITE_GERAL
}

export async function registrarTentativa(ip: string, sucesso: boolean) {
  const sql = db()
  await sql`insert into tentativa_login (ip, sucesso) values (${ip}, ${sucesso})`
  await sql`delete from tentativa_login where em < now() - interval '7 days'`
}

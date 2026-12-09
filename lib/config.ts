import { randomBytes } from 'node:crypto'
import * as webpush from 'web-push'
import { db } from './db.js'
import { completarFiltros } from './filtros.js'
import type { Filtros } from './tipos.js'

/** Lê uma configuração; se não existir, grava o valor gerado (só a primeira chamada ganha). */
async function obterOuCriar<T>(chave: string, gerar: () => T): Promise<T> {
  const sql = db()
  const [linha] = await sql`select valor from configuracao where chave = ${chave}`
  if (linha) return linha.valor as T
  await sql`insert into configuracao (chave, valor) values (${chave}, ${sql.json(gerar() as never)}) on conflict do nothing`
  const [criada] = await sql`select valor from configuracao where chave = ${chave}`
  return criada.valor as T
}

export async function obterFiltros(): Promise<Filtros> {
  const [linha] = await db()`select valor from configuracao where chave = 'filtros'`
  return completarFiltros(linha?.valor as Partial<Filtros> | undefined)
}

export async function salvarFiltros(filtros: Filtros): Promise<void> {
  const sql = db()
  await sql`insert into configuracao (chave, valor) values ('filtros', ${sql.json(filtros as never)})
            on conflict (chave) do update set valor = excluded.valor`
}

export interface ChavesVapid {
  publicKey: string
  privateKey: string
}

/** Chaves do Web Push, criadas sozinhas na primeira vez e guardadas no banco. */
export function obterVapid(): Promise<ChavesVapid> {
  return obterOuCriar('vapid', () => webpush.generateVAPIDKeys())
}

/** Segredo que assina o cookie de sessão. */
export async function obterSegredoSessao(): Promise<string> {
  if (process.env.APP_SEGREDO) return process.env.APP_SEGREDO
  return obterOuCriar('segredo_sessao', () => randomBytes(32).toString('base64url'))
}

/** Chave que a extensão do Chrome usa para mandar vagas. Aparece nos Ajustes do app. */
export function obterChaveExtensao(): Promise<string> {
  return obterOuCriar('chave_extensao', () => randomBytes(24).toString('base64url'))
}

export async function novaChaveExtensao(): Promise<string> {
  const sql = db()
  const chave = randomBytes(24).toString('base64url')
  await sql`insert into configuracao (chave, valor) values ('chave_extensao', ${sql.json(chave)})
            on conflict (chave) do update set valor = excluded.valor`
  return chave
}

/** Chave que o script do Gmail usa para buscar envios e mandar respostas. Aparece nos Ajustes de Empregos. */
export function obterChaveGmail(): Promise<string> {
  return obterOuCriar('chave_gmail', () => randomBytes(24).toString('base64url'))
}

export async function novaChaveGmail(): Promise<string> {
  const sql = db()
  const chave = randomBytes(24).toString('base64url')
  await sql`insert into configuracao (chave, valor) values ('chave_gmail', ${sql.json(chave)})
            on conflict (chave) do update set valor = excluded.valor`
  return chave
}

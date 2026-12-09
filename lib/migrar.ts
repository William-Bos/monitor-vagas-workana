import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { db, esquema } from './db.js'

const PASTA = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'migracoes')

/** Aplica os arquivos de migracoes/ que ainda não rodaram. Pode chamar quantas vezes quiser. */
export async function migrar(): Promise<string[]> {
  const sql = db()
  const s = esquema()
  await sql.unsafe(`create schema if not exists ${s}`)
  await sql.unsafe(`create table if not exists ${s}.migracao (nome text primary key, em timestamptz not null default now())`)
  const feitas = new Set((await sql`select nome from migracao`).map((r) => r.nome as string))
  const arquivos = (await readdir(PASTA)).filter((a) => a.endsWith('.sql')).sort()
  const aplicadas: string[] = []
  for (const arquivo of arquivos) {
    if (feitas.has(arquivo)) continue
    const conteudo = await readFile(join(PASTA, arquivo), 'utf8')
    await sql.begin(async (tx) => {
      await tx.unsafe(`set local search_path to ${s}`)
      await tx.unsafe(conteudo)
      await tx`insert into migracao (nome) values (${arquivo})`
    })
    aplicadas.push(arquivo)
  }
  return aplicadas
}

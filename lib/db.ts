import postgres from 'postgres'

export type Sql = postgres.Sql

let conexao: Sql | null = null

export function esquema(): string {
  const s = process.env.DATABASE_SCHEMA || 'monitor_vagas'
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('DATABASE_SCHEMA inválido')
  return s
}

/** Uma conexão por processo. prepare: false para funcionar no pooler do Supabase (porta 6543). */
export function db(): Sql {
  if (!conexao) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('Falta a variável DATABASE_URL')
    conexao = postgres(url, {
      prepare: false,
      max: process.env.VERCEL ? 1 : 5,
      idle_timeout: 20,
      onnotice: () => {},
      connection: { search_path: esquema() },
    })
  }
  return conexao
}

export async function fecharDb() {
  if (conexao) {
    const c = conexao
    conexao = null
    await c.end({ timeout: 5 })
  }
}

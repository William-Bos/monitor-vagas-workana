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
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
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

/**
 * Conexões presas: se o pooler do Supabase perde a conexão sem avisar, as consultas ficam esperando para sempre
 * e o app inteiro fica "carregando" (aconteceu em 09/12, 20h36). Este teste roda um "select 1"; se não voltar
 * em poucos segundos, joga fora todas as conexões e o próximo pedido abre conexões novas.
 */
export async function testarDb(limiteMs = 8000): Promise<boolean> {
  if (!process.env.DATABASE_URL) return true
  let relogio: NodeJS.Timeout | undefined
  const estourou = new Promise<false>((r) => (relogio = setTimeout(() => r(false), limiteMs)))
  const ok = await Promise.race([db()`select 1`.then(() => true as const, () => false as const), estourou])
  clearTimeout(relogio)
  if (!ok) await reiniciarDb()
  return ok
}

async function reiniciarDb() {
  const velha = conexao
  conexao = null
  console.warn('Banco sem resposta: conexões descartadas e reabertas')
  if (velha) await velha.end({ timeout: 0 }).catch(() => {})
}

/** Vigia o banco a cada minuto (só no servidor). */
export function vigiarDb(intervaloMs = 60_000) {
  const t = setInterval(() => void testarDb().catch(() => {}), intervaloMs)
  t.unref()
}

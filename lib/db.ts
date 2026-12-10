import postgres from 'postgres'

export type Sql = postgres.Sql

let conexao: Sql | null = null

export function esquema(): string {
  const s = process.env.DATABASE_SCHEMA || 'monitor_vagas'
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('DATABASE_SCHEMA inválido')
  return s
}

/**
 * O servidor fica ligado o tempo todo, então usa o pooler do Supabase em modo sessão (porta 5432), que guarda
 * uma conexão de verdade para cada conexão do app. O modo transação (6543) é para funções que nascem e morrem
 * a cada pedido e, com o servidor ligado direto, deixava consultas presas sem resposta (09 e 10/12).
 * DB_MODO_TRANSACAO=1 volta para a 6543.
 */
export function urlDoBanco(url: string): string {
  try {
    const u = new URL(url)
    if (u.hostname.endsWith('.pooler.supabase.com') && u.port === '6543' && process.env.DB_MODO_TRANSACAO !== '1') {
      u.port = '5432'
      return u.toString()
    }
  } catch {
    /* endereço fora do padrão: usa como veio */
  }
  return url
}

/** Uma conexão por processo. prepare: false para funcionar também no pooler em modo transação. */
export function db(): Sql {
  if (!conexao) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('Falta a variável DATABASE_URL')
    conexao = postgres(urlDoBanco(url), {
      prepare: false,
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
      // nada espera para sempre: consulta com mais de 30 s é cancelada (e a conexão fechada se nem o cancelamento voltar),
      // pedido esperando conexão livre desiste em 15 s, e uma consulta por vez em cada conexão (sem fila dentro dela)
      query_timeout: 30,
      cancel_timeout: 3,
      queue_timeout: 15,
      max_pipeline: 1,
      onnotice: () => {},
      connection: {
        search_path: esquema(),
        // no banco: espera por trava e transação aberta à toa também têm limite
        lock_timeout: 10_000,
        idle_in_transaction_session_timeout: 30_000,
      },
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
export async function testarDb(limiteMs = 5000): Promise<boolean> {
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

/** Vigia o banco a cada 30 s (só no servidor). */
export function vigiarDb(intervaloMs = 30_000) {
  const t = setInterval(() => void testarDb().catch(() => {}), intervaloMs)
  t.unref()
}

/** Para o /saude/banco: mostra a porta usada e se os limites de tempo chegaram no banco. */
export async function infoDb(): Promise<string> {
  const url = process.env.DATABASE_URL
  if (!url) return 'sem banco'
  const porta = new URL(urlDoBanco(url)).port || '5432'
  const [l] = await db()`select current_setting('idle_in_transaction_session_timeout') as ociosa, current_setting('lock_timeout') as trava`
  return `porta ${porta} · transação parada ${l.ociosa} · trava ${l.trava}`
}

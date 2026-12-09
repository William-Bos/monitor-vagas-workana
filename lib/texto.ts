/** Minúsculas e sem acento, para comparar palavras-chave sem se preocupar com grafia. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

/** "há 3 min", "há 2 h", "há 4 dias". */
export function haQuantoTempo(data: string | Date, agora: Date = new Date()): string {
  const ms = agora.getTime() - new Date(data).getTime()
  const min = Math.max(0, Math.round(ms / 60000))
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'há 1 dia' : `há ${d} dias`
}

const UNIDADES: [RegExp, number][] = [
  [/^(minuto|min|minute)/, 60_000],
  [/^(hora|hour|h\b)/, 3_600_000],
  [/^(dia|day)/, 86_400_000],
  [/^(semana|week)/, 7 * 86_400_000],
  [/^(mes|month)/, 30 * 86_400_000],
  [/^(ano|year)/, 365 * 86_400_000],
]

/** Meia-noite de hoje no fuso de Brasília (a Workana mostra "Ontem" pelo fuso de lá, que é igual). */
function meiaNoiteSP(agora: Date): Date {
  const sp = new Date(agora.getTime() - 3 * 3_600_000)
  sp.setUTCHours(0, 0, 0, 0)
  return new Date(sp.getTime() + 3 * 3_600_000)
}

/**
 * Converte "Publicado: há 2 horas", "Ontem", "hace 3 días", "5 minutes ago" num horário.
 * Usa o limite mais recente possível ("há 2 horas" = 2 h atrás), então a estimativa
 * nunca fica mais antiga que a verdade; leituras seguintes podem só puxar para trás.
 */
export function estimarPublicacao(texto: string | null | undefined, agora: Date = new Date()): Date | null {
  if (!texto) return null
  const t = normalizar(texto).replace(/^publicad[oa]:?\s*/, '').trim()
  if (/^(agora|ahora|now|just now|hoje|hoy|today|instantes|momentos|segundos|hace (unos )?segundos)/.test(t)) return agora
  if (/^(ontem|ayer|yesterday)/.test(t)) return new Date(meiaNoiteSP(agora).getTime() - 60_000)
  const m = t.match(/(\d+|um|uma|un|una|an|a)\s+([a-z]+)/)
  if (!m) return null
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : 1
  const unidade = UNIDADES.find(([re]) => re.test(m[2]))
  if (!unidade) return null
  return new Date(agora.getTime() - n * unidade[1])
}

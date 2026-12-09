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

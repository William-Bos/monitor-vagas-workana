/** Horário da tarefa do Claude: de hora em hora, no minuto 7, das 8h07 às 22h07 (horário de Brasília). */
export const RODADA = { minuto: 7, primeira: 8, ultima: 22 }

const BRASILIA = -3 * 60 // sem horário de verão desde 2019

/** Próxima rodada do Claude depois de `agora`. */
export function proximaRodada(agora: Date = new Date()): Date {
  // "relógio de Brasília" representado em UTC para fazer as contas
  const local = new Date(agora.getTime() + BRASILIA * 60000)
  const alvo = new Date(local)
  alvo.setUTCSeconds(0, 0)
  alvo.setUTCMinutes(RODADA.minuto)
  if (alvo <= local) alvo.setUTCHours(alvo.getUTCHours() + 1)
  if (alvo.getUTCHours() < RODADA.primeira) alvo.setUTCHours(RODADA.primeira)
  else if (alvo.getUTCHours() > RODADA.ultima) {
    alvo.setUTCDate(alvo.getUTCDate() + 1)
    alvo.setUTCHours(RODADA.primeira)
  }
  return new Date(alvo.getTime() - BRASILIA * 60000)
}

/** "às 13h07" / "amanhã às 8h07", e quanto falta. */
export function textoProximaRodada(agora: Date = new Date()): string {
  const p = proximaRodada(agora)
  const hora = p.toLocaleTimeString('pt-BR', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(':', 'h')
  const dia = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const min = Math.max(1, Math.round((p.getTime() - agora.getTime()) / 60000))
  const falta = min < 60 ? `em ${min} min` : `em ${Math.floor(min / 60)} h ${min % 60} min`
  return `${dia(p) === dia(agora) ? '' : 'amanhã '}às ${hora} (${falta})`
}

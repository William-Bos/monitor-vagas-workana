/**
 * Ritmo da Workana, somando os 2 PCs: no máximo 1 olhada da lista a cada RITMO.listaMin e 1 página de
 * vaga a cada RITMO.detalheMin. Cada PC pergunta a cada 3-6 min; se o outro acabou de olhar, este pula.
 * Depois de um bloqueio de IP, ninguém olha até passar a espera.
 */
export const RITMO = { listaMin: 3, detalheMin: 8, intervalo: { min: 3, max: 6 } }
const pc = { ultimaLista: 0, ultimoDetalhe: 0, pausaAte: 0 }

export function decidirOlhada(agora = Date.now()): { lista: boolean; detalhe: boolean } {
  if (agora < pc.pausaAte || agora - pc.ultimaLista < RITMO.listaMin * 60_000) return { lista: false, detalhe: false }
  pc.ultimaLista = agora
  const detalhe = agora - pc.ultimoDetalhe >= RITMO.detalheMin * 60_000
  if (detalhe) pc.ultimoDetalhe = agora
  return { lista: true, detalhe }
}

export function pausarOlhadas(minutos: number, agora = Date.now()) {
  pc.pausaAte = Math.max(pc.pausaAte, agora + minutos * 60_000)
}

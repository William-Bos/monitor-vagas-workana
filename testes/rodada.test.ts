import { describe, expect, it } from 'vitest'
import { proximaRodada, textoProximaRodada } from '../lib/rodada.js'

const sp = (iso: string) => new Date(`${iso}-03:00`)

describe('próxima rodada do Claude', () => {
  it('no minuto 7 de cada hora, das 8h às 22h de Brasília', () => {
    expect(proximaRodada(sp('2026-12-09T11:57:00'))).toEqual(sp('2026-12-09T12:07:00'))
    expect(proximaRodada(sp('2026-12-09T12:07:00'))).toEqual(sp('2026-12-09T13:07:00'))
    expect(proximaRodada(sp('2026-12-09T06:30:00'))).toEqual(sp('2026-12-09T08:07:00'))
    expect(proximaRodada(sp('2026-12-09T22:10:00'))).toEqual(sp('2026-12-10T08:07:00'))
    expect(proximaRodada(sp('2026-12-09T23:59:00'))).toEqual(sp('2026-12-10T08:07:00'))
  })
  it('texto com quanto falta', () => {
    expect(textoProximaRodada(sp('2026-12-09T11:57:00'))).toBe('às 12h07 (em 10 min)')
    expect(textoProximaRodada(sp('2026-12-09T22:30:00'))).toBe('amanhã às 8h07 (em 9 h 37 min)')
  })
})

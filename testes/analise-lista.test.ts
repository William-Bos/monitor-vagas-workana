import { describe, expect, it } from 'vitest'
import { validarAnalise } from '../lib/analise.js'

describe('tópicos da análise', () => {
  const base = { vagaId: 1, nota: 7, resumo: 'ok' }
  it('aceita lista de verdade', () => {
    const r = validarAnalise({ ...base, pontosBons: ['a', ' b '] })
    expect(typeof r !== 'string' && r.pontosBons).toEqual(['a', 'b'])
  })
  it('aceita lista em JSON como texto', () => {
    const r = validarAnalise({ ...base, pontosRuins: '["x","y"]' as unknown as string[] })
    expect(typeof r !== 'string' && r.pontosRuins).toEqual(['x', 'y'])
  })
  it('aceita um item por linha', () => {
    const r = validarAnalise({ ...base, perguntas: '- Qual prazo?\n2) Tem API?' as unknown as string[] })
    expect(typeof r !== 'string' && r.perguntas).toEqual(['Qual prazo?', 'Tem API?'])
  })
})

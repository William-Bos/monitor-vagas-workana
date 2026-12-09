import { describe, expect, it } from 'vitest'
import { detectarIdioma } from '../lib/idioma.js'
import { emPedacos } from '../lib/traduzir.js'

describe('tradução', () => {
  it('reconhece o idioma', () => {
    expect(detectarIdioma('Buscamos un desarrollador experto para la creación de una plataforma')).toBe('es')
    expect(detectarIdioma('We are looking for a developer to build the bot')).toBe('en')
    expect(detectarIdioma('Precisamos de um sistema de atendimento com integração')).toBe('pt')
  })
  it('divide o texto em pedaços de até 450 bytes', () => {
    const texto = 'Frase de teste com acentuação. '.repeat(60)
    const p = emPedacos(texto)
    expect(p.length).toBeGreaterThan(1)
    for (const x of p) expect(new TextEncoder().encode(x).length).toBeLessThanOrEqual(450)
    expect(p.join('')).toBe(texto.trimEnd() + ' ')
  })
})

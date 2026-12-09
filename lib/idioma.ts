/** Palpite simples do idioma pelas palavras mais comuns. Serve para decidir se mostra o botão Traduzir. */
export type Idioma = 'pt' | 'es' | 'en'

const PALAVRAS: Record<Idioma, Set<string>> = {
  pt: new Set(['não', 'uma', 'os', 'das', 'dos', 'em', 'um', 'você', 'são', 'também', 'precisamos', 'desenvolvimento', 'com', 'ao', 'pelo', 'pela', 'seu', 'sua', 'é']),
  es: new Set(['una', 'los', 'las', 'del', 'en', 'un', 'por', 'buscamos', 'desarrollo', 'también', 'debe', 'el', 'y', 'con', 'al', 'su', 'es', 'necesitamos']),
  en: new Set(['the', 'and', 'for', 'with', 'to', 'of', 'a', 'we', 'are', 'is', 'you', 'looking', 'need', 'must', 'will', 'our', 'build', 'an', 'in']),
}

export function detectarIdioma(texto: string): Idioma {
  const pontos: Record<Idioma, number> = { pt: 0, es: 0, en: 0 }
  for (const p of texto.toLowerCase().split(/[^\p{L}]+/u)) {
    if (!p) continue
    for (const idioma of ['pt', 'es', 'en'] as const) if (PALAVRAS[idioma].has(p)) pontos[idioma]++
    if (/ção$|ções$|[ãõ]/.test(p)) pontos.pt += 2
    if (/ción$|ciones$|ñ/.test(p)) pontos.es += 2
  }
  const melhor = (['pt', 'es', 'en'] as const).reduce((a, b) => (pontos[b] > pontos[a] ? b : a))
  return pontos[melhor] === 0 ? 'pt' : melhor
}

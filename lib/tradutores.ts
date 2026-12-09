import type { Idioma } from './idioma.js'

/**
 * Tradutores grátis e sem chave, que funcionam no servidor e no navegador.
 * Em IP de nuvem (Render) eles costumam bloquear por excesso de uso; no celular ou PC do William funcionam,
 * por isso o app tenta no servidor e, se falhar, traduz no próprio navegador e manda o resultado para guardar.
 */
export async function traduzirSemChave(titulo: string, descricao: string, idioma: Idioma): Promise<{ titulo: string; descricao: string }> {
  const erros: string[] = []
  for (const traduzir of [comGoogle, comMyMemory]) {
    try {
      return { titulo: await traduzir(titulo, idioma), descricao: descricao ? await traduzir(descricao, idioma) : '' }
    } catch (e) {
      erros.push(String(e))
    }
  }
  throw new Error(erros.join(' | '))
}

/** Endpoint público do Google Tradutor (o mesmo das extensões de navegador). Texto em pedaços de até ~1800 bytes. */
async function comGoogle(texto: string, idioma: Idioma): Promise<string> {
  const saida: string[] = []
  for (const pedaco of emPedacos(texto, 1800)) {
    const url = new URL('https://translate.googleapis.com/translate_a/single')
    url.searchParams.set('client', 'gtx')
    url.searchParams.set('sl', idioma)
    url.searchParams.set('tl', 'pt')
    url.searchParams.set('dt', 't')
    url.searchParams.set('q', pedaco)
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw new Error(`Google respondeu ${r.status}`)
    const j = (await r.json()) as unknown
    const partes = Array.isArray(j) && Array.isArray(j[0]) ? (j[0] as unknown[]) : []
    const texto = partes.map((p) => (Array.isArray(p) && typeof p[0] === 'string' ? p[0] : '')).join('')
    if (!texto.trim()) throw new Error('Google respondeu vazio')
    saida.push(texto)
  }
  return saida.join('').trim()
}

/** MyMemory aceita até 500 bytes por chamada: divide por frases. */
export function emPedacos(texto: string, maxBytes = 450): string[] {
  const bytes = (s: string) => new TextEncoder().encode(s).length
  const frases = texto.match(/[^.!?\n]+[.!?]*\s*|\n+/g) ?? [texto]
  const pedacos: string[] = []
  let atual = ''
  for (const f of frases) {
    if (bytes(atual + f) <= maxBytes) {
      atual += f
      continue
    }
    if (atual) pedacos.push(atual)
    atual = ''
    if (bytes(f) <= maxBytes) atual = f
    else {
      // frase grande demais: corta por palavras
      for (const w of f.split(/(\s+)/)) {
        if (bytes(atual + w) > maxBytes) {
          pedacos.push(atual)
          atual = ''
        }
        atual += w
      }
    }
  }
  if (atual) pedacos.push(atual)
  return pedacos.filter((p) => p.trim())
}

async function comMyMemory(texto: string, idioma: Idioma): Promise<string> {
  const saida: string[] = []
  for (const pedaco of emPedacos(texto)) {
    const url = new URL('https://api.mymemory.translated.net/get')
    url.searchParams.set('q', pedaco.trim())
    url.searchParams.set('langpair', `${idioma}|pt-BR`)
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) })
    const j = (await r.json().catch(() => ({}))) as { responseStatus?: number | string; responseData?: { translatedText?: string }; responseDetails?: string }
    if (!r.ok || Number(j.responseStatus) !== 200 || !j.responseData?.translatedText) {
      throw new Error(j.responseDetails || `Tradutor respondeu ${r.status}`)
    }
    saida.push(j.responseData.translatedText)
  }
  return saida.join(' ').replace(/\s+\n/g, '\n').trim()
}

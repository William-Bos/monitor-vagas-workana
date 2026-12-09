import { detectarIdioma, type Idioma } from './idioma.js'

/**
 * Tradução para o português feita pelo próprio app, sem o Claude.
 * Com GROQ_API_KEY usa um modelo da Groq (melhor e com limite maior); sem ela usa o MyMemory, grátis e sem cadastro.
 */
export interface Traduzido {
  idioma: Idioma
  titulo: string
  descricao: string
}

export async function traduzirParaPortugues(titulo: string, descricao: string): Promise<Traduzido | 'ja_em_portugues'> {
  const idioma = detectarIdioma(`${titulo}\n${descricao}`)
  if (idioma === 'pt') return 'ja_em_portugues'
  if (process.env.GROQ_API_KEY) {
    try {
      return { idioma, ...(await comGroq(titulo, descricao, idioma)) }
    } catch (e) {
      console.warn('Groq falhou, tentando MyMemory:', e)
    }
  }
  return {
    idioma,
    titulo: await comMyMemory(titulo, idioma),
    descricao: descricao ? await comMyMemory(descricao, idioma) : '',
  }
}

const NOME: Record<Idioma, string> = { pt: 'português', es: 'espanhol', en: 'inglês' }

async function comGroq(titulo: string, descricao: string, idioma: Idioma): Promise<{ titulo: string; descricao: string }> {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      model: process.env.GROQ_MODELO || 'llama-3.3-70b-versatile',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Traduza do ${NOME[idioma]} para o português do Brasil, natural e fiel, sem resumir nem comentar. Responda só JSON {"titulo": "...", "descricao": "..."}.`,
        },
        { role: 'user', content: JSON.stringify({ titulo, descricao }) },
      ],
    }),
  })
  if (!r.ok) throw new Error(`Groq ${r.status}`)
  const j = (await r.json()) as { choices?: { message?: { content?: string } }[] }
  const t = JSON.parse(j.choices?.[0]?.message?.content ?? '{}') as { titulo?: unknown; descricao?: unknown }
  if (typeof t.titulo !== 'string' || typeof t.descricao !== 'string') throw new Error('Groq respondeu fora do formato')
  return { titulo: t.titulo.trim(), descricao: t.descricao.trim() }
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

import { detectarIdioma, type Idioma } from './idioma.js'
import { traduzirSemChave } from './tradutores.js'

export { emPedacos } from './tradutores.js'

/**
 * Tradução para o português feita pelo próprio app, sem o Claude.
 * Com GROQ_API_KEY usa um modelo da Groq; sem ela (ou se falhar) usa o Google Tradutor público e, de reserva, o MyMemory.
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
      console.warn('Groq falhou, tentando os tradutores grátis:', e)
    }
  }
  return { idioma, ...(await traduzirSemChave(titulo, descricao, idioma)) }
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

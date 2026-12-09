// Currículo adaptado: o Claude escreve em Markdown simples e aqui vira uma página A4.
// O script do Gmail transforma esta página em PDF e anexa no e-mail.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** **negrito**, *itálico* e [texto](https://link). Links só http(s) e mailto. */
function emLinha(t: string): string {
  return esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/g, '<a href="$2">$1</a>')
}

/** Subconjunto de Markdown: #, ##, ###, listas com - ou *, parágrafos e --- . */
export function markdownParaHtml(md: string): string {
  const saida: string[] = []
  let lista = false
  let paragrafo: string[] = []
  const fecharParagrafo = () => {
    if (paragrafo.length) saida.push(`<p>${paragrafo.map(emLinha).join('<br>')}</p>`)
    paragrafo = []
  }
  const fecharLista = () => {
    if (lista) saida.push('</ul>')
    lista = false
  }
  for (const bruta of md.replace(/\r/g, '').split('\n')) {
    const linha = bruta.trim()
    const titulo = linha.match(/^(#{1,3})\s+(.*)$/)
    const item = linha.match(/^[-*•]\s+(.*)$/)
    if (!linha) {
      fecharParagrafo()
      fecharLista()
    } else if (/^-{3,}$/.test(linha)) {
      fecharParagrafo()
      fecharLista()
      saida.push('<hr>')
    } else if (titulo) {
      fecharParagrafo()
      fecharLista()
      const n = titulo[1].length
      saida.push(`<h${n}>${emLinha(titulo[2])}</h${n}>`)
    } else if (item) {
      fecharParagrafo()
      if (!lista) saida.push('<ul>')
      lista = true
      saida.push(`<li>${emLinha(item[1])}</li>`)
    } else {
      fecharLista()
      paragrafo.push(linha)
    }
  }
  fecharParagrafo()
  fecharLista()
  return saida.join('\n')
}

const ESTILO = `
  @page { size: A4; margin: 14mm 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; line-height: 1.38; color: #1f2937; margin: 0; }
  h1 { font-size: 20pt; margin: 0 0 2pt; color: #0f172a; }
  h2 { font-size: 11.5pt; text-transform: uppercase; letter-spacing: .04em; color: #0f766e; border-bottom: 1px solid #cbd5e1; padding-bottom: 2pt; margin: 12pt 0 5pt; }
  h3 { font-size: 10.5pt; margin: 8pt 0 2pt; color: #0f172a; }
  p { margin: 0 0 5pt; }
  ul { margin: 0 0 6pt; padding-left: 14pt; }
  li { margin: 0 0 2pt; }
  a { color: #0f766e; text-decoration: none; }
  hr { border: 0; border-top: 1px solid #e2e8f0; margin: 8pt 0; }
`

export function curriculoHtml(md: string, nome: string): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(nome ? `Currículo - ${nome}` : 'Currículo')}</title><style>${ESTILO}</style></head><body>${markdownParaHtml(md)}</body></html>`
}

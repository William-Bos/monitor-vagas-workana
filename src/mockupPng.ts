// Imagens PNG dos mockups. Cada uma é gerada UMA vez (no navegador, fora da tela) e enviada ao
// servidor; depois qualquer aparelho baixa a imagem pronta, na hora.
import { domToPng } from 'modern-screenshot'
import type { Mockup, Vaga } from '../lib/tipos'

export const TAMANHO = { desktop: { w: 1280, h: 800 }, celular: { w: 390, h: 844 } } as const

/** Nome legível do arquivo: "Título da vaga - 1 Painel da agenda.png" (sem caracteres que o sistema recusa). */
export function nomeArquivo(vaga: Vaga, i: number, m: Mockup): string {
  const limpo = (s: string, max: number) => {
    const t = s.replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim()
    if (t.length <= max) return t
    const corte = t.slice(0, max)
    return (corte.lastIndexOf(' ') > max / 2 ? corte.slice(0, corte.lastIndexOf(' ')) : corte).trim()
  }
  return `${limpo(vaga.titulo, 50)} - ${i + 1} ${limpo(m.titulo, 40)}.png`
}

/** Uma imagem por vez: no celular, gerar várias juntas trava a tela. */
let fila: Promise<unknown> = Promise.resolve()
function naFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const r = fila.then(tarefa, tarefa)
  fila = r.catch(() => undefined)
  return r
}

async function desenhar(m: Mockup): Promise<Blob> {
  const { w, h } = TAMANHO[m.formato] ?? TAMANHO.desktop
  const quadro = document.createElement('iframe')
  quadro.setAttribute('sandbox', 'allow-same-origin')
  quadro.setAttribute('aria-hidden', 'true')
  quadro.style.cssText = `position:fixed;left:-20000px;top:0;width:${w}px;height:${h}px;border:0;pointer-events:none`
  const carregou = new Promise<void>((ok) => (quadro.onload = () => ok()))
  quadro.srcdoc = m.html
  document.body.appendChild(quadro)
  try {
    await carregou
    const doc = quadro.contentDocument
    if (!doc) throw new Error('mockup sem documento')
    const url = await domToPng(doc.documentElement, { width: w, height: h, scale: 2, backgroundColor: '#ffffff' })
    return await (await fetch(url)).blob()
  } finally {
    quadro.remove()
  }
}

const cache = new Map<string, Promise<Blob>>()

/** PNG do mockup: a imagem guardada no servidor ou, se ainda não existe, gera e guarda. */
export function pngDoMockup(vagaId: number, i: number, m: Mockup): Promise<Blob> {
  const chave = m.png ?? `${vagaId}-${i}-${m.html.length}-${m.html.slice(-200)}`
  let p = cache.get(chave)
  if (!p) {
    p = (async () => {
      if (m.png) {
        const r = await fetch(m.png, { credentials: 'same-origin' })
        if (r.ok) return r.blob()
      }
      const blob = await naFila(() => desenhar(m))
      fetch(`/api/mockup?vaga=${vagaId}&i=${i}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'image/png' }, body: blob }).catch(() => undefined)
      return blob
    })()
    p.catch(() => cache.delete(chave))
    cache.set(chave, p)
  }
  return p
}

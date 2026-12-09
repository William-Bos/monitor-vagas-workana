import { useEffect, useRef, type ReactNode } from 'react'

const LIMITE = 100
const FOLGA = 10

type Gesto = { x: number; y: number; dx: number; modo: 'indefinido' | 'arrastar' | 'rolar' }

/**
 * Cartão que dá para arrastar: direita = aprovar, esquerda = descartar.
 * Um toque sem arrastar chama onToque.
 *
 * No celular usa eventos de toque com touchmove não-passivo: assim que o gesto
 * é horizontal, a página para de rolar e o navegador não cancela o arraste no
 * meio (era isso que fazia o cartão voltar sozinho). No computador usa o mouse.
 * O cartão é movido direto no estilo, sem re-render a cada pixel.
 */
export function Arrastavel({
  children,
  onDireita,
  onEsquerda,
  onToque,
  rotuloDireita = '',
  rotuloEsquerda = '',
}: {
  children: ReactNode
  /** Sem ação de um lado, o cartão só estica um pouco e volta. */
  onDireita?: () => void
  onEsquerda?: () => void
  onToque: () => void
  rotuloDireita?: string
  rotuloEsquerda?: string
}) {
  const cartao = useRef<HTMLDivElement>(null)
  const fundo = useRef<HTMLDivElement>(null)
  const rotulo = useRef<HTMLSpanElement>(null)
  const gesto = useRef<Gesto | null>(null)
  const saiu = useRef(false)
  const acoes = useRef({ onDireita, onEsquerda, onToque, rotuloDireita, rotuloEsquerda })
  acoes.current = { onDireita, onEsquerda, onToque, rotuloDireita, rotuloEsquerda }

  function pintar(dx: number, animar: boolean) {
    const c = cartao.current
    const f = fundo.current
    if (!c || !f) return
    c.style.transition = animar ? 'transform 0.22s ease-out' : 'none'
    c.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 25}deg)` : ''
    const direita = dx >= 0
    f.style.opacity = String(Math.min(1, Math.abs(dx) / LIMITE))
    const texto = direita ? acoes.current.rotuloDireita : acoes.current.rotuloEsquerda
    const cor = texto.startsWith('↩') ? 'bg-sky-500/20 text-sky-300' : direita ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
    f.className = `absolute inset-0 flex items-center rounded-2xl px-6 text-sm font-semibold ${direita ? 'justify-start' : 'justify-end'} ${cor}`
    const temAcao = direita ? acoes.current.onDireita : acoes.current.onEsquerda
    if (!temAcao) f.style.opacity = '0'
    if (rotulo.current) rotulo.current.textContent = texto
  }

  function comecar(x: number, y: number) {
    if (saiu.current) return
    gesto.current = { x, y, dx: 0, modo: 'indefinido' }
  }

  /** Devolve true quando o gesto é um arraste horizontal (para bloquear a rolagem). */
  function mover(x: number, y: number): boolean {
    const g = gesto.current
    if (!g) return false
    const mx = x - g.x
    const my = y - g.y
    if (g.modo === 'indefinido') {
      if (Math.abs(mx) < FOLGA && Math.abs(my) < FOLGA) return false
      g.modo = Math.abs(mx) > Math.abs(my) ? 'arrastar' : 'rolar'
    }
    if (g.modo !== 'arrastar') return false
    const temAcao = mx > 0 ? acoes.current.onDireita : acoes.current.onEsquerda
    g.dx = temAcao ? mx : mx * 0.15
    pintar(g.dx, false)
    return true
  }

  function terminar() {
    const g = gesto.current
    gesto.current = null
    if (!g) return
    if (g.modo === 'indefinido') {
      acoes.current.onToque()
      return
    }
    if (g.modo !== 'arrastar') return
    const acao = g.dx > 0 ? acoes.current.onDireita : acoes.current.onEsquerda
    if (acao && Math.abs(g.dx) > LIMITE) {
      const lado = g.dx > 0 ? 1 : -1
      saiu.current = true
      pintar(lado * 600, true)
      setTimeout(acao, 200)
      // Se a mudança falhar e a vaga voltar para a lista, o cartão reaparece no lugar.
      setTimeout(() => {
        saiu.current = false
        pintar(0, false)
      }, 2000)
    } else pintar(0, true)
  }

  // Toque: listeners nativos, porque o React registra touchmove como passivo.
  useEffect(() => {
    const el = cartao.current
    if (!el) return
    const inicio = (e: TouchEvent) => e.touches.length === 1 && comecar(e.touches[0].clientX, e.touches[0].clientY)
    const movimento = (e: TouchEvent) => {
      const t = e.touches[0]
      if (t && mover(t.clientX, t.clientY) && e.cancelable) e.preventDefault()
    }
    const fim = () => terminar()
    const cancelado = () => {
      const g = gesto.current
      gesto.current = null
      if (g?.modo === 'arrastar') pintar(0, true)
    }
    el.addEventListener('touchstart', inicio, { passive: true })
    el.addEventListener('touchmove', movimento, { passive: false })
    el.addEventListener('touchend', fim)
    el.addEventListener('touchcancel', cancelado)
    return () => {
      el.removeEventListener('touchstart', inicio)
      el.removeEventListener('touchmove', movimento)
      el.removeEventListener('touchend', fim)
      el.removeEventListener('touchcancel', cancelado)
    }
  }, [])

  return (
    <div className="relative select-none">
      <div ref={fundo} className="absolute inset-0 rounded-2xl" style={{ opacity: 0 }}>
        <span ref={rotulo} />
      </div>
      <div
        ref={cartao}
        className="relative"
        style={{ touchAction: 'pan-y', willChange: 'transform' }}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          comecar(e.clientX, e.clientY)
        }}
        onPointerMove={(e) => e.pointerType === 'mouse' && mover(e.clientX, e.clientY)}
        onPointerUp={(e) => e.pointerType === 'mouse' && terminar()}
        onClick={(e) => {
          // O toque/clique já foi tratado em terminar(); evita abrir links do cartão.
          e.preventDefault()
        }}
      >
        {children}
      </div>
    </div>
  )
}

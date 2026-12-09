import { useRef, useState, type ReactNode } from 'react'

const LIMITE = 100

/**
 * Cartão que dá para arrastar: direita = aprovar, esquerda = descartar.
 * Um toque sem arrastar chama onToque.
 */
export function Arrastavel({
  children,
  onDireita,
  onEsquerda,
  onToque,
  rotuloDireita = '✓ Interessa',
}: {
  children: ReactNode
  onDireita: () => void
  onEsquerda: () => void
  onToque: () => void
  rotuloDireita?: string
}) {
  const [dx, setDx] = useState(0)
  const [saindo, setSaindo] = useState<0 | 1 | -1>(0)
  const inicio = useRef<{ x: number; y: number } | null>(null)
  const arrastando = useRef(false)

  function soltar() {
    const atual = dx
    inicio.current = null
    if (!arrastando.current) {
      setDx(0)
      onToque()
      return
    }
    arrastando.current = false
    if (Math.abs(atual) > LIMITE) {
      const lado = atual > 0 ? 1 : -1
      setSaindo(lado)
      setTimeout(() => (lado === 1 ? onDireita() : onEsquerda()), 220)
    } else setDx(0)
  }

  const deslocamento = saindo ? saindo * 600 : dx
  const forca = Math.min(1, Math.abs(dx) / LIMITE)

  return (
    <div className="relative select-none">
      <div
        className={`absolute inset-0 flex items-center rounded-2xl px-6 text-sm font-semibold ${
          dx >= 0 ? 'justify-start bg-emerald-500/20 text-emerald-300' : 'justify-end bg-rose-500/20 text-rose-300'
        }`}
        style={{ opacity: saindo ? 1 : forca }}
      >
        {dx >= 0 ? rotuloDireita : 'Descartar ✗'}
      </div>
      <div
        style={{
          transform: `translateX(${deslocamento}px) rotate(${deslocamento / 25}deg)`,
          transition: inicio.current ? 'none' : 'transform 0.22s ease-out',
          touchAction: 'pan-y',
        }}
        onPointerDown={(e) => {
          inicio.current = { x: e.clientX, y: e.clientY }
          arrastando.current = false
        }}
        onPointerMove={(e) => {
          if (!inicio.current) return
          const mx = e.clientX - inicio.current.x
          const my = e.clientY - inicio.current.y
          if (!arrastando.current && Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) {
            arrastando.current = true
            ;(e.target as Element).setPointerCapture?.(e.pointerId)
          }
          if (arrastando.current) setDx(mx)
          else if (Math.abs(my) > 8) inicio.current = null // é rolagem da página
        }}
        onPointerUp={() => inicio.current && soltar()}
        onPointerCancel={() => {
          inicio.current = null
          arrastando.current = false
          setDx(0)
        }}
      >
        {children}
      </div>
    </div>
  )
}

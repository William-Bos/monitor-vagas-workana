import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function Topo({ titulo, voltar, direita }: { titulo: string; voltar?: boolean; direita?: ReactNode }) {
  return (
    <header className="mb-4 flex items-center gap-3">
      {voltar && (
        <Link to="/" className="-ml-2 rounded-full p-2 text-slate-300 hover:bg-slate-800" aria-label="Voltar">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
      )}
      <h1 className="flex-1 text-xl font-semibold">{titulo}</h1>
      {direita}
    </header>
  )
}

export function Etiqueta({ children, cor = 'cinza' }: { children: ReactNode; cor?: 'cinza' | 'verde' | 'ambar' | 'vermelho' | 'azul' }) {
  const cores = {
    cinza: 'bg-slate-800 text-slate-300',
    verde: 'bg-emerald-500/15 text-emerald-300',
    ambar: 'bg-amber-500/15 text-amber-300',
    azul: 'bg-sky-500/15 text-sky-300',
    vermelho: 'bg-rose-500/15 text-rose-300',
  }
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs ${cores[cor]}`}>{children}</span>
}

export function Cartao({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-800 bg-slate-900 p-4 ${className}`}>{children}</section>
}

export function Carregando() {
  return <p className="py-10 text-center text-slate-400">Carregando…</p>
}

/** Nota de 0 a 10 que o Claude deu, com cor por faixa. */
export function Nota({ valor, grande }: { valor: number; grande?: boolean }) {
  const cor = valor >= 8 ? 'bg-emerald-400 text-slate-950' : valor >= 5 ? 'bg-amber-300 text-slate-950' : 'bg-slate-700 text-slate-200'
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-bold ${cor} ${grande ? 'size-11 text-lg' : 'size-7 text-sm'}`} title="Nota do Claude">
      {valor}
    </span>
  )
}

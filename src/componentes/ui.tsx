import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'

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
      <Engrenagem />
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
  return (
    <div className="grid place-items-center py-14" role="status" aria-label="Carregando">
      <span className="size-9 animate-spin rounded-full border-[3px] border-slate-700 border-t-sky-400" />
    </div>
  )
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

/** Ajustes fica numa engrenagem no topo de todas as telas. */
function Engrenagem() {
  const { pathname } = useLocation()
  if (pathname === '/ajustes') return null
  return (
    <Link to="/ajustes" className="-mr-2 rounded-full p-2 text-slate-300 hover:bg-slate-800" aria-label="Ajustes">
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </svg>
    </Link>
  )
}

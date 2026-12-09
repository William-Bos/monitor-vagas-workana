import { useEffect, useState } from 'react'

export type ItemEtapa = { id: string; nome: string; n?: number; cor: string; destaque?: string; separado?: boolean }

const ALTURA_BARRA = 'max(0.5rem, calc(env(safe-area-inset-bottom) - 0.75rem))'

/**
 * Botão flutuante na altura do dedão com a etapa atual; tocando, as etapas abrem em botões grandes
 * logo acima (a primeira da lista fica mais perto do dedo).
 */
export function MenuEtapas({ itens, atual, escolher }: { itens: ItemEtapa[]; atual: string; escolher: (id: string) => void }) {
  const [aberto, setAberto] = useState(false)
  const ativo = itens.find((i) => i.id === atual)
  const alerta = itens.some((i) => i.destaque && i.id !== atual)

  useEffect(() => {
    if (!aberto) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberto])

  return (
    <>
      {aberto && <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-[3px]" onClick={() => setAberto(false)} />}
      <div className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4" style={{ bottom: `calc(${ALTURA_BARRA} + 5rem)` }}>
        <div className="flex w-full max-w-xl flex-col items-end gap-2.5">
          {aberto &&
            [...itens].reverse().map((i) => (
              <button
                key={i.id}
                onClick={() => {
                  escolher(i.id)
                  setAberto(false)
                }}
                className={`${i.separado ? 'mb-3 ' : ''}pointer-events-auto flex h-14 min-w-60 items-center justify-between gap-4 rounded-full border px-5 text-[17px] font-semibold shadow-xl shadow-black/50 active:scale-[0.98] ${
                  i.id === atual
                    ? 'border-slate-100 bg-slate-100 text-slate-950'
                    : i.destaque
                      ? 'border-sky-500/50 bg-slate-800 text-sky-200'
                      : 'border-slate-700 bg-slate-800 text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="size-2.5 rounded-full" style={{ background: i.id === atual ? '#020617' : i.cor }} />
                  {i.nome}
                </span>
                <span className={`text-sm font-medium ${i.id === atual ? 'text-slate-600' : i.destaque ? 'text-sky-300' : 'text-slate-400'}`}>
                  {i.destaque ?? (i.n || '')}
                </span>
              </button>
            ))}
          {aberto ? (
            <button
              onClick={() => setAberto(false)}
              aria-label="Fechar"
              className="pointer-events-auto grid size-14 place-items-center rounded-full bg-slate-100 text-3xl font-light text-slate-950 shadow-xl shadow-black/60"
            >
              ×
            </button>
          ) : (
            <button
              onClick={() => setAberto(true)}
              className="pointer-events-auto relative flex h-14 items-center gap-2.5 rounded-full bg-slate-100 pl-4 pr-5 text-base font-semibold text-slate-950 shadow-xl shadow-black/60 active:scale-[0.97]"
            >
              <span className="grid size-5 grid-cols-2 gap-[3px]">
                {[0, 1, 2, 3].map((k) => <span key={k} className="rounded-[3px] bg-slate-950" />)}
              </span>
              {ativo?.nome}
              {ativo?.n ? <span className="rounded-full bg-slate-950 px-2 py-0.5 text-xs text-slate-100">{ativo.n}</span> : null}
              {alerta && <span className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-slate-950 bg-sky-400" />}
            </button>
          )}
        </div>
      </div>
    </>
  )
}

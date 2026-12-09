import { useState } from 'react'

/** Ao marcar como Aprovada: pergunta quanto você ganhou de fato (pode ser diferente do orçamento). */
export function PerguntaGanho({ titulo, sugestao, confirmar, cancelar }: { titulo: string; sugestao?: number | null; confirmar: (valor: number) => void; cancelar: () => void }) {
  const [texto, setTexto] = useState(sugestao ? String(sugestao) : '')
  const valor = Number(texto.replace(/\./g, '').replace(',', '.'))
  const ok = texto.trim() !== '' && Number.isFinite(valor) && valor >= 0
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 p-4 backdrop-blur-sm" onClick={cancelar}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (ok) confirmar(Math.round(valor * 100) / 100)
        }}
        className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">Aprovada</p>
        <h2 className="mt-1 text-lg font-semibold leading-snug">Quanto você ganhou?</h2>
        <p className="mt-1 line-clamp-2 text-sm text-slate-400">{titulo}</p>
        <label className="mt-4 flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 px-4 focus-within:border-emerald-400">
          <span className="text-lg text-slate-400">R$</span>
          <input
            autoFocus
            inputMode="decimal"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="0"
            className="min-w-0 flex-1 bg-transparent py-3.5 text-2xl font-semibold tabular-nums outline-none"
          />
        </label>
        <p className="mt-1.5 text-xs text-slate-500">O valor que você recebeu de fato. Entra nas Métricas.</p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={cancelar} className="flex-1 rounded-2xl bg-slate-800 py-3 text-slate-300">Cancelar</button>
          <button disabled={!ok} className="flex-[2] rounded-2xl bg-emerald-400 py-3 font-semibold text-slate-950 disabled:opacity-40">Salvar</button>
        </div>
      </form>
    </div>
  )
}

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { copiar } from '../copiar'
import { montarPromptOutraIA } from '../../lib/prompt'
import type { Vaga } from '../../lib/tipos'

/** Plano B quando acaba o limite do Claude: copia um pedido completo, sem conector, para colar no ChatGPT, Gemini etc. */
export function CopiarOutraIA({ vaga, className = '' }: { vaga: Vaga; className?: string }) {
  const [copiado, setCopiado] = useState(false)
  const { data: filtros } = useQuery({ queryKey: ['filtros'], queryFn: api.filtros })
  return (
    <button
      disabled={!filtros}
      onClick={async () => {
        await copiar(montarPromptOutraIA(vaga, filtros?.perfil ?? '', filtros))
        setCopiado(true)
        setTimeout(() => setCopiado(false), 2500)
      }}
      className={`w-full rounded-xl border border-slate-700 py-2.5 text-sm text-slate-300 disabled:opacity-40 ${className}`}
    >
      {copiado ? 'Copiado! Cole no ChatGPT, Gemini…' : 'Copiar pedido para outra IA (sem limite do Claude)'}
    </button>
  )
}

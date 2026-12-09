import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api'

const CHAVE = 'novidadeVista'

/** Cartão no topo da lista quando o app ganhou algo novo. Some depois de "Entendi". */
export function AvisoNovidades() {
  const { data } = useQuery({ queryKey: ['novidades'], queryFn: api.novidades, staleTime: 10 * 60_000 })
  const [vista, setVista] = useState(() => localStorage.getItem(CHAVE))
  const nova = data?.novidades[0]
  const forcar = new URLSearchParams(location.search).has('novidades')
  if (!nova || (vista === nova.id && !forcar)) return null
  function fechar() {
    localStorage.setItem(CHAVE, nova!.id)
    setVista(nova!.id)
    if (forcar) history.replaceState(null, '', location.pathname)
  }
  return (
    <div className="mt-3 rounded-2xl border border-violet-500/40 bg-violet-500/10 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-violet-300">Novidade no app</p>
      <p className="mt-0.5 font-medium text-slate-100">{nova.titulo}</p>
      <ul className="mt-2 space-y-1">
        {nova.itens.map((t, i) => (
          <li key={i} className="flex gap-2 text-sm leading-snug text-slate-300">
            <span className="text-violet-300">•</span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
      <button onClick={fechar} className="mt-3 rounded-full bg-violet-500/20 px-4 py-1.5 text-sm text-violet-100">
        Entendi
      </button>
    </div>
  )
}

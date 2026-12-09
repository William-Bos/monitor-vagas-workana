import { useSearchParams } from 'react-router-dom'

export type Area = 'workana' | 'empregos'

/** Lado escolhido nas telas Claude e Métricas: vem da URL (?area=) ou do último usado. */
export function useArea(): [Area, (a: Area) => void] {
  const [params, setParams] = useSearchParams()
  const daUrl = params.get('area')
  const area: Area = daUrl === 'empregos' || daUrl === 'workana' ? daUrl : localStorage.getItem('area') === 'empregos' ? 'empregos' : 'workana'
  const mudar = (a: Area) => {
    localStorage.setItem('area', a)
    setParams({ area: a }, { replace: true })
  }
  return [area, mudar]
}

/** Chavinha Workana / Empregos. */
export function Segmento({ area, mudar }: { area: Area; mudar: (a: Area) => void }) {
  const botao = (a: Area, nome: string, cor: string) => (
    <button onClick={() => mudar(a)} className={`flex-1 rounded-full py-1.5 text-sm font-medium transition ${area === a ? `${cor} text-slate-950` : 'text-slate-400'}`}>
      {nome}
    </button>
  )
  return (
    <div className="mb-4 flex rounded-full border border-slate-800 bg-slate-900 p-1">
      {botao('workana', 'Workana', 'bg-emerald-400')}
      {botao('empregos', 'Empregos', 'bg-sky-400')}
    </div>
  )
}

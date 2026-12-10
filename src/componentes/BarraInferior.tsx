import { NavLink, useLocation } from 'react-router-dom'

const ICONE_LISTA = <path d="M4 7h16M4 12h16M4 17h10" />
const ICONE_CLAUDE = <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
const ICONE_CLIENTES = <path d="M4 10h16l-1.5-5h-13zM5 10v9h14v-9M9.5 19v-5h5v5M4 10c0 1.4 1.1 2.5 2.7 2.5S9.3 11.4 9.3 10c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1.1 2.5 2.6 2.5S20 11.4 20 10" />
const ICONE_METRICAS = <path d="M5 20V11M12 20V5M19 20v-6" />

const ICONE_EMPREGOS = (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <ellipse cx="12" cy="12" rx="3.6" ry="8.5" />
    <path d="M3.8 9.5h16.4M3.8 14.5h16.4" />
  </>
)

/** Workana, Empregos e Clientes (locais) lado a lado; Claude e Métricas têm a chavinha Workana / Empregos dentro. */
const ITENS = [
  { para: '/', nome: 'Workana', icone: ICONE_LISTA },
  { para: '/empregos', nome: 'Empregos', icone: ICONE_EMPREGOS },
  { para: '/clientes', nome: 'Clientes', icone: ICONE_CLIENTES },
  { para: '/relatorios', nome: 'Claude', icone: ICONE_CLAUDE },
  { para: '/metricas', nome: 'Métricas', icone: ICONE_METRICAS },
]

export const areaDe = (caminho: string): 'workana' | 'empregos' => (caminho.startsWith('/empregos') ? 'empregos' : 'workana')

/** Barra de navegação flutuante (solta do fundo, como as do iPhone). */
export function BarraInferior() {
  const { pathname } = useLocation()
  if (pathname === '/entrar') return null
  return (
    <nav
      className="fixed inset-x-0 z-30 flex justify-center px-3"
      style={{ bottom: 'max(0.5rem, calc(env(safe-area-inset-bottom) - 0.75rem))' }}
    >
      <div className="flex w-full max-w-xl gap-1 rounded-full border border-white/10 bg-slate-800/75 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl">
        {ITENS.map((i) => (
          <NavLink
            key={i.para}
            to={i.para}
            end
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 rounded-full px-1 py-1.5 text-[11px] transition-colors ${
                isActive ? 'bg-white/10 text-white' : 'text-slate-400 active:bg-white/5'
              }`
            }
          >
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
              {i.icone}
            </svg>
            {i.nome}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

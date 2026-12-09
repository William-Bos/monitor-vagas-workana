import { NavLink, useLocation } from 'react-router-dom'

const ICONE_LISTA = <path d="M4 7h16M4 12h16M4 17h10" />
const ICONE_CLAUDE = <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
const ICONE_METRICAS = <path d="M5 20V11M12 20V5M19 20v-6" />
const ICONE_AJUSTES = (
  <>
    <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
    <circle cx="15" cy="6" r="2" />
    <circle cx="9" cy="12" r="2" />
    <circle cx="17" cy="18" r="2" />
  </>
)

/** Cada app (Workana e Empregos) tem as próprias abas; nada de um aparece no outro. */
const ITENS = {
  workana: [
    { para: '/', nome: 'Vagas', icone: ICONE_LISTA },
    { para: '/relatorios', nome: 'Claude', icone: ICONE_CLAUDE },
    { para: '/metricas', nome: 'Métricas', icone: ICONE_METRICAS },
    { para: '/ajustes', nome: 'Ajustes', icone: ICONE_AJUSTES },
  ],
  empregos: [
    { para: '/empregos', nome: 'Vagas', icone: ICONE_LISTA },
    { para: '/empregos/claude', nome: 'Claude', icone: ICONE_CLAUDE },
    { para: '/empregos/metricas', nome: 'Métricas', icone: ICONE_METRICAS },
    { para: '/empregos/ajustes', nome: 'Ajustes', icone: ICONE_AJUSTES },
  ],
}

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
        {ITENS[areaDe(pathname)].map((i) => (
          <NavLink
            key={i.para}
            to={i.para}
            end
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 rounded-full px-2 py-1.5 text-[11px] transition-colors ${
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

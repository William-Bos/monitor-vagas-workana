import { useEffect } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { areaDe } from './BarraInferior'

/** Chave no topo: Workana | Empregos. O app abre no último lado que você usou. */
export function TrocaArea() {
  const { pathname, search } = useLocation()
  const navegar = useNavigate()
  const area = areaDe(pathname)

  useEffect(() => {
    if (pathname === '/entrar') return
    localStorage.setItem('area', area)
  }, [area, pathname])

  // Abriu pelo ícone (/) mas da última vez estava em Empregos: volta para lá.
  useEffect(() => {
    if (pathname === '/' && !search && localStorage.getItem('area') === 'empregos' && !sessionStorage.getItem('abriu')) navegar('/empregos', { replace: true })
    sessionStorage.setItem('abriu', '1')
    // só na primeira tela
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (pathname === '/entrar') return null
  const estilo = (ativo: boolean, cor: string) =>
    `flex-1 rounded-full py-1.5 text-center text-sm font-medium transition ${ativo ? `${cor} text-slate-950` : 'text-slate-400'}`
  return (
    <div className="mb-4 flex rounded-full border border-slate-800 bg-slate-900 p-1">
      <NavLink to="/" className={() => estilo(area === 'workana', 'bg-emerald-400')}>
        Workana
      </NavLink>
      <NavLink to="/empregos" className={() => estilo(area === 'empregos', 'bg-sky-400')}>
        Empregos
      </NavLink>
    </div>
  )
}

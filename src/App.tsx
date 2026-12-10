import { Navigate, Route, Routes } from 'react-router-dom'
import Entrar from './paginas/Entrar'
import Lista from './paginas/Lista'
import Detalhe from './paginas/Detalhe'
import Ajustes from './paginas/Ajustes'
import Metricas from './paginas/Metricas'
import Relatorios from './paginas/Relatorios'
import Empregos from './paginas/Empregos'
import MetricasEmprego from './paginas/MetricasEmprego'
import Clientes from './paginas/Clientes'
import { Segmento, useArea } from './componentes/Segmento'
import { Topo } from './componentes/ui'
import { BarraInferior } from './componentes/BarraInferior'

function PaginaClaude() {
  const [area, mudar] = useArea()
  return (
    <>
      <Topo titulo="Claude" />
      <Segmento area={area} mudar={mudar} />
      <Relatorios key={area} area={area} />
    </>
  )
}

function PaginaMetricas() {
  const [area, mudar] = useArea()
  return (
    <>
      <Topo titulo="Métricas" />
      <Segmento area={area} mudar={mudar} />
      {area === 'empregos' ? <MetricasEmprego /> : <Metricas />}
    </>
  )
}

export default function App() {
  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-36 pt-[max(1rem,env(safe-area-inset-top))]">
      <Routes>
        <Route path="/" element={<Lista />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/vaga/:id" element={<Detalhe />} />
        <Route path="/propostas" element={<Navigate to="/?aba=propostas" replace />} />
        <Route path="/ajustes" element={<Ajustes />} />
        <Route path="/metricas" element={<PaginaMetricas />} />
        <Route path="/relatorios" element={<PaginaClaude />} />
        <Route path="/empregos" element={<Empregos />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/empregos/claude" element={<Navigate to="/relatorios?area=empregos" replace />} />
        <Route path="/empregos/metricas" element={<Navigate to="/metricas?area=empregos" replace />} />
        <Route path="/empregos/ajustes" element={<Navigate to="/ajustes" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BarraInferior />
    </div>
  )
}

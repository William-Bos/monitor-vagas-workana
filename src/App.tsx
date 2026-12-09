import { Navigate, Route, Routes } from 'react-router-dom'
import Entrar from './paginas/Entrar'
import Lista from './paginas/Lista'
import Detalhe from './paginas/Detalhe'
import Ajustes from './paginas/Ajustes'
import Metricas from './paginas/Metricas'
import Relatorios from './paginas/Relatorios'
import Empregos from './paginas/Empregos'
import AjustesEmprego from './paginas/AjustesEmprego'
import MetricasEmprego from './paginas/MetricasEmprego'
import { TrocaArea } from './componentes/TrocaArea'
import { BarraInferior } from './componentes/BarraInferior'

export default function App() {
  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-36 pt-[max(1rem,env(safe-area-inset-top))]">
      <TrocaArea />
      <Routes>
        <Route path="/" element={<Lista />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/vaga/:id" element={<Detalhe />} />
        <Route path="/ajustes" element={<Ajustes />} />
        <Route path="/metricas" element={<Metricas />} />
        <Route path="/relatorios" element={<Relatorios />} />
        <Route path="/empregos" element={<Empregos />} />
        <Route path="/empregos/claude" element={<Relatorios area="empregos" />} />
        <Route path="/empregos/metricas" element={<MetricasEmprego />} />
        <Route path="/empregos/ajustes" element={<AjustesEmprego />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BarraInferior />
    </div>
  )
}

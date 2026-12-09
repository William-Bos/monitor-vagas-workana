import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { NOME_RESPOSTA, type TipoResposta } from '../../lib/tipos-emprego'
import { Carregando, Cartao, Topo } from '../componentes/ui'

function Numero({ valor, rotulo, destaque }: { valor: string | number; rotulo: string; destaque?: boolean }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <p className={`text-2xl font-semibold tabular-nums ${destaque ? 'text-sky-300' : ''}`}>{valor}</p>
      <p className="mt-0.5 text-xs text-slate-400">{rotulo}</p>
    </div>
  )
}

const ORDEM_RESPOSTAS: TipoResposta[] = ['entrevista', 'teste', 'pedido_info', 'recusa', 'visualizada', 'recebida', 'outro']

export default function MetricasEmprego() {
  const { data: m, isLoading } = useQuery({ queryKey: ['metricas-emprego'], queryFn: api.metricasEmprego, refetchInterval: 60_000 })
  if (isLoading || !m) return (<><Topo titulo="Métricas · Empregos" /><Carregando /></>)

  const maior = Math.max(1, ...m.porDia.map((d) => Math.max(d.lidas, d.enviadas)))
  const taxa = m.enviadas ? Math.round((m.comResposta / m.enviadas) * 100) : null
  const funil = [
    { rotulo: 'Vagas remotas lidas', valor: m.lidas },
    { rotulo: 'Combinam com você', valor: m.combinam },
    { rotulo: 'Nota 8 ou mais', valor: m.boas },
    { rotulo: 'Currículos enviados', valor: m.enviadas },
    { rotulo: 'Com resposta da empresa', valor: m.comResposta },
    { rotulo: 'Entrevistas', valor: m.respostas.entrevista ?? 0 },
  ]

  return (
    <>
      <Topo titulo="Métricas · Empregos" />
      <div className="grid grid-cols-3 gap-2">
        <Numero valor={m.enviadasHoje} rotulo="currículos hoje" destaque />
        <Numero valor={m.enviadas7d} rotulo="em 7 dias" />
        <Numero valor={m.enviadas30d} rotulo="em 30 dias" />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Numero valor={taxa == null ? '–' : `${taxa}%`} rotulo="taxa de resposta" />
        <Numero valor={m.respostas.entrevista ?? 0} rotulo="entrevistas" destaque />
        <Numero valor={m.notaMedia == null ? '–' : String(m.notaMedia).replace('.', ',')} rotulo="nota média do Claude" />
      </div>

      <Cartao className="mt-4">
        <h2 className="font-medium">Últimos 14 dias</h2>
        <div className="mt-1 flex gap-4 text-xs text-slate-400">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-slate-600" /> vagas lidas</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-sky-400" /> currículos enviados</span>
        </div>
        <div className="mt-4 flex h-36 items-end gap-1" role="img" aria-label="Vagas lidas e currículos enviados por dia">
          {m.porDia.map((d) => {
            const dia = new Date(`${d.dia}T12:00:00`)
            return (
              <div key={d.dia} className="flex flex-1 flex-col items-center gap-1" title={`${dia.toLocaleDateString('pt-BR')}: ${d.lidas} lidas, ${d.enviadas} enviados, ${d.respostas} respostas`}>
                <div className="flex h-28 w-full items-end justify-center gap-px">
                  <div className="w-1/2 rounded-t bg-slate-600" style={{ height: `${(d.lidas / maior) * 100}%` }} />
                  <div className="w-1/2 rounded-t bg-sky-400" style={{ height: `${(d.enviadas / maior) * 100}%` }} />
                </div>
                <span className="text-[10px] text-slate-500">{dia.getDate()}</span>
              </div>
            )
          })}
        </div>
      </Cartao>

      <Cartao className="mt-4">
        <h2 className="font-medium">Funil</h2>
        <div className="mt-3 space-y-3">
          {funil.map((f) => (
            <div key={f.rotulo}>
              <div className="flex justify-between text-sm">
                <span className="text-slate-300">{f.rotulo}</span>
                <span className="tabular-nums">{f.valor}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-slate-800">
                <div className="h-2 rounded-full bg-sky-500" style={{ width: `${m.lidas ? Math.max(f.valor ? 1 : 0, (f.valor / m.lidas) * 100) : 0}%` }} />
              </div>
            </div>
          ))}
          <p className="text-xs text-slate-500">
            Em Quero: {m.quero} · Enviados por e-mail: {m.porEmail} · Descartadas: {m.descartadas}
          </p>
        </div>
      </Cartao>

      <Cartao className="mt-4">
        <h2 className="font-medium">Respostas</h2>
        {Object.keys(m.respostas).length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Nenhuma resposta ainda.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {ORDEM_RESPOSTAS.filter((t) => m.respostas[t]).map((t) => (
              <li key={t} className="flex justify-between">
                <span className="text-slate-300">{NOME_RESPOSTA[t]}</span>
                <span className="tabular-nums">{m.respostas[t]}</span>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </>
  )
}

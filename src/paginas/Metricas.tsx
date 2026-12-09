import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { Carregando, Cartao, Topo } from '../componentes/ui'

const real = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

function tempo(min: number) {
  if (min < 60) return `${min} min`
  const h = min / 60
  return h < 24 ? `${h.toFixed(1).replace('.', ',')} h` : `${Math.round(h / 24)} dias`
}

function Numero({ valor, rotulo, destaque }: { valor: string | number; rotulo: string; destaque?: boolean }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <p className={`text-2xl font-semibold tabular-nums ${destaque ? 'text-emerald-300' : ''}`}>{valor}</p>
      <p className="mt-0.5 text-xs text-slate-400">{rotulo}</p>
    </div>
  )
}

export default function Metricas() {
  const { data: m, isLoading } = useQuery({ queryKey: ['metricas'], queryFn: api.metricas, refetchInterval: 60_000 })
  if (isLoading || !m) return (<><Topo titulo="Métricas" voltar /><Carregando /></>)

  const maior = Math.max(1, ...m.porDia.map((d) => Math.max(d.enviadas, d.lidas)))
  const funil = [
    { rotulo: 'Vagas lidas', valor: m.lidas },
    { rotulo: 'Combinam com você', valor: m.combinam },
    { rotulo: 'Interessaram (ainda sem proposta)', valor: m.interessa },
    { rotulo: 'Propostas enviadas', valor: m.enviadas },
  ]

  return (
    <>
      <Topo titulo="Métricas" voltar />
      <div className="grid grid-cols-3 gap-2">
        <Numero valor={m.enviadasHoje} rotulo="propostas hoje" destaque />
        <Numero valor={m.enviadas7d} rotulo="em 7 dias" />
        <Numero valor={m.enviadas30d} rotulo="em 30 dias" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Numero valor={m.minutosAteEnviar == null ? '–' : tempo(m.minutosAteEnviar)} rotulo="da vaga aparecer até você enviar (mediana)" />
        <Numero valor={m.ticketMedio == null ? '–' : real(m.ticketMedio)} rotulo="valor médio das vagas em que enviou" />
      </div>

      <Cartao className="mt-4">
        <h2 className="font-medium">Últimos 14 dias</h2>
        <div className="mt-1 flex gap-4 text-xs text-slate-400">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-slate-600" /> vagas lidas</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-emerald-400" /> propostas enviadas</span>
        </div>
        <div className="mt-4 flex h-36 items-end gap-1" role="img" aria-label="Vagas lidas e propostas enviadas por dia">
          {m.porDia.map((d) => {
            const dia = new Date(`${d.dia}T12:00:00`)
            return (
              <div key={d.dia} className="flex flex-1 flex-col items-center gap-1" title={`${dia.toLocaleDateString('pt-BR')}: ${d.lidas} lidas, ${d.enviadas} enviadas`}>
                <div className="flex h-28 w-full items-end justify-center gap-px">
                  <div className="w-1/2 rounded-t bg-slate-600" style={{ height: `${(d.lidas / maior) * 100}%` }} />
                  <div className="w-1/2 rounded-t bg-emerald-400" style={{ height: `${(d.enviadas / maior) * 100}%` }} />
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
                <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${m.lidas ? (f.valor / m.lidas) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
          <p className="text-xs text-slate-500">Descartadas: {m.descartadas}</p>
        </div>
      </Cartao>
    </>
  )
}

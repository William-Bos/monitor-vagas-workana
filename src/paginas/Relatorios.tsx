import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { haQuantoTempo } from '../../lib/texto'
import type { Vaga } from '../../lib/tipos'
import { Carregando, Cartao, Nota, Topo } from '../componentes/ui'
import { PopupVaga } from '../componentes/PopupVaga'

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })

export default function Relatorios({ area = 'workana' }: { area?: 'workana' | 'empregos' }) {
  const { data, isLoading } = useQuery({ queryKey: ['relatorios', area], queryFn: () => api.relatorios(area), refetchInterval: 60_000 })
  const [aberta, setAberta] = useState<Vaga | null>(null)
  const cliente = useQueryClient()
  const navegar = useNavigate()

  async function abrir(id: number) {
    if (area === 'empregos') return navegar(`/empregos?vaga=${id}`)
    const r = await api.vaga(id)
    setAberta(r.vaga)
  }

  return (
    <>
      <Topo titulo={area === "empregos" ? "Claude · Empregos" : "Claude · Workana"} />
      {isLoading && <Carregando />}
      {data && data.relatorios.length === 0 && (
        <p className="py-10 text-center text-slate-500">
          Ainda não há relatórios. Eles aparecem aqui quando o Claude roda a análise agendada (8h às 22h, de meia em meia hora).
        </p>
      )}
      <div className="space-y-3">
        {data?.relatorios.map((r) => (
          <Cartao key={r.id}>
            <p className="text-xs text-slate-500">
              {dia(r.fim)} · {r.inicio ? `${hora(r.inicio)} às ${hora(r.fim)}` : hora(r.fim)} · {haQuantoTempo(r.fim)}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-100">{r.resumo}</p>
            {r.destaques.length > 0 && (
              <div className="mt-3 space-y-2">
                {r.destaques.map((d) => (
                  <button key={d.id} onClick={() => abrir(d.id)} className="flex w-full items-center gap-3 rounded-xl bg-slate-950/60 p-2.5 text-left">
                    {d.nota != null && <Nota valor={d.nota} />}
                    <span className="flex-1 text-sm">{d.titulo}</span>
                    <span className="text-slate-500">›</span>
                  </button>
                ))}
              </div>
            )}
          </Cartao>
        ))}
      </div>
      {aberta && (
        <PopupVaga
          vaga={aberta}
          fechar={() => setAberta(null)}
          fazer={(g) => {
            const id = aberta.id
            setAberta(null)
            ;('voltar' in g ? api.voltarStatus(id) : api.mudarStatus(id, g.status)).finally(() => cliente.invalidateQueries())
          }}
        />
      )}
    </>
  )
}

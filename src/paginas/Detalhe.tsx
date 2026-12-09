import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { linkClaude } from '../../lib/prompt'
import { haQuantoTempo } from '../../lib/texto'
import { NOME_STATUS, STATUS, type Status } from '../../lib/tipos'
import { Carregando, Cartao, Etiqueta, Topo } from '../componentes/ui'

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
  } catch {
    // navegadores antigos: copia por uma caixa de texto escondida
    const area = document.createElement('textarea')
    area.value = texto
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
}

export default function Detalhe() {
  const id = Number(useParams().id)
  const cliente = useQueryClient()
  const [copiado, setCopiado] = useState(false)
  const [verPrompt, setVerPrompt] = useState(false)
  const { data, isLoading, error } = useQuery({ queryKey: ['vaga', id], queryFn: () => api.vaga(id) })
  const status = useMutation({
    mutationFn: (s: Status) => api.mudarStatus(id, s),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ['vaga', id] })
      cliente.invalidateQueries({ queryKey: ['vagas'] })
    },
  })

  if (isLoading) return <Carregando />
  if (error || !data) return <p className="py-10 text-center text-rose-400">{(error as Error)?.message ?? 'Erro'}</p>
  const { vaga, prompt } = data

  async function copiarPrompt() {
    await copiar(prompt)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  return (
    <>
      <Topo titulo="Vaga" voltar />
      <h2 className="text-2xl font-semibold leading-tight">{vaga.titulo}</h2>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {vaga.orcamentoTexto && <Etiqueta cor="verde">{vaga.orcamentoTexto}</Etiqueta>}
        {vaga.propostas != null && <Etiqueta>{vaga.propostas} propostas</Etiqueta>}
        {vaga.pais && <Etiqueta>{vaga.pais}</Etiqueta>}
        {vaga.pagamentoVerificado && <Etiqueta cor="verde">Pagamento verificado</Etiqueta>}
        {vaga.urgente && <Etiqueta cor="vermelho">Urgente</Etiqueta>}
        <Etiqueta>{vaga.publicadaTexto ?? `vista ${haQuantoTempo(vaga.encontradaEm)}`}</Etiqueta>
      </div>
      <p className={`mt-2 text-sm ${vaga.combina ? 'text-amber-300' : 'text-slate-500'}`}>
        {vaga.combina ? '✓ ' : '✗ '}
        {vaga.motivo}
      </p>

      <button
        onClick={copiarPrompt}
        className={`mt-5 w-full rounded-2xl py-4 text-lg font-semibold transition ${
          copiado ? 'bg-emerald-300 text-slate-950' : 'bg-emerald-500 text-slate-950 active:bg-emerald-400'
        }`}
      >
        {copiado ? 'Copiado! Agora cole no Claude' : 'Copiar prompt para o Claude'}
      </button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <a href={linkClaude(prompt)} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-800 py-3 text-center text-sm">
          Abrir no Claude
        </a>
        <a href={vaga.url} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-800 py-3 text-center text-sm">
          Ver na Workana
        </a>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2">
        {STATUS.map((s) => (
          <button
            key={s}
            disabled={status.isPending}
            onClick={() => status.mutate(s)}
            className={`rounded-xl border py-2.5 text-sm ${
              vaga.status === s ? 'border-emerald-400 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 text-slate-300'
            }`}
          >
            {NOME_STATUS[s]}
          </button>
        ))}
      </div>

      <Cartao className="mt-5">
        <h3 className="mb-2 text-sm font-medium text-slate-400">Descrição do cliente</h3>
        <p className="whitespace-pre-wrap leading-relaxed">{vaga.descricao || 'Sem descrição na lista. Veja na Workana.'}</p>
        {vaga.habilidades.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {vaga.habilidades.map((h) => <Etiqueta key={h}>{h}</Etiqueta>)}
          </div>
        )}
      </Cartao>

      <button onClick={() => setVerPrompt(!verPrompt)} className="mt-4 text-sm text-slate-400 underline">
        {verPrompt ? 'Esconder prompt' : 'Ver o prompt que será copiado'}
      </button>
      {verPrompt && <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-900 p-3 text-xs text-slate-300">{prompt}</pre>}
    </>
  )
}

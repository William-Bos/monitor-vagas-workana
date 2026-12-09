import { linkExterno } from '../externo'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient, type UseMutationResult } from '@tanstack/react-query'
import { api } from '../api'
import { copiar } from '../copiar'
import { linkClaude } from '../../lib/prompt'
import { haQuantoTempo } from '../../lib/texto'
import { NOME_STATUS, type Gesto, type Vaga } from '../../lib/tipos'
import { AnaliseClaude, BotoesDoFluxo, DescricaoVaga, OrcamentoReais, QuadroPreco, useTraducao } from '../componentes/PopupVaga'
import { Carregando, Cartao, Etiqueta, Topo } from '../componentes/ui'
import { PropostaPronta } from '../componentes/PropostaPronta'
import type { Proposta } from '../../lib/tipos'

export default function Detalhe() {
  const id = Number(useParams().id)
  const cliente = useQueryClient()
  const [copiado, setCopiado] = useState(false)
  const [verPrompt, setVerPrompt] = useState(false)
  const { data, isLoading, error } = useQuery({ queryKey: ['vaga', id], queryFn: () => api.vaga(id) })
  const status = useMutation({
    mutationFn: (g: Gesto) => ('voltar' in g ? api.voltarStatus(id) : api.mudarStatus(id, g.status, g.valor)),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ['vaga', id] })
      cliente.invalidateQueries({ queryKey: ['vagas'] })
    },
  })

  if (isLoading) return <Carregando />
  if (error || !data) return <p className="py-10 text-center text-rose-400">{(error as Error)?.message ?? 'Erro'}</p>
  return <VagaDetalhada vaga={data.vaga} proposta={data.proposta} prompt={data.prompt} status={status} copiado={copiado} setCopiado={setCopiado} verPrompt={verPrompt} setVerPrompt={setVerPrompt} />
}

function VagaDetalhada({
  vaga,
  proposta,
  prompt,
  status,
  copiado,
  setCopiado,
  verPrompt,
  setVerPrompt,
}: {
  vaga: Vaga
  proposta: Proposta | null
  prompt: string
  status: UseMutationResult<unknown, Error, Gesto>
  copiado: boolean
  setCopiado: (v: boolean) => void
  verPrompt: boolean
  setVerPrompt: (v: boolean) => void
}) {
  const t = useTraducao(vaga)

  async function copiarPrompt() {
    await copiar(prompt)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  return (
    <>
      <Topo titulo="Vaga" voltar />
      <h2 className="text-2xl font-semibold leading-tight">{t.titulo}</h2>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <OrcamentoReais vaga={vaga} />
        {vaga.propostas != null && <Etiqueta>{vaga.propostas} propostas</Etiqueta>}
        {vaga.pais && <Etiqueta>{vaga.pais}</Etiqueta>}
        {vaga.pagamentoVerificado && <Etiqueta cor="verde">Pagamento verificado</Etiqueta>}
        {vaga.urgente && <Etiqueta cor="vermelho">Urgente</Etiqueta>}
        <Etiqueta>{`Publicada ${haQuantoTempo(vaga.publicadaEm)}`}</Etiqueta>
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
        <a {...linkExterno(vaga.url)} className="rounded-xl bg-slate-800 py-3 text-center text-sm">
          Ver na Workana
        </a>
      </div>

      <div className="mt-5">
        <p className="mb-2 text-sm text-slate-400">Agora em: {NOME_STATUS[vaga.status]}</p>
        <BotoesDoFluxo vaga={vaga} fazer={(g) => status.mutate(g)} ocupado={status.isPending} />
      </div>

      <PropostaPronta vaga={vaga} proposta={proposta} />
      <QuadroPreco vaga={vaga} />
      {vaga.analise && <AnaliseClaude vaga={vaga} />}

      <Cartao className="mt-5">
        <h3 className="mb-2 text-sm font-medium text-slate-400">Descrição do cliente</h3>
        <DescricaoVaga vaga={vaga} t={t} />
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

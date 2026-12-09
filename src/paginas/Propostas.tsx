import { linkExterno } from '../externo'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { PropostaPronta } from '../componentes/PropostaPronta'
import { AnaliseClaude, DescricaoVaga, OrcamentoReais, useTraducao } from '../componentes/PopupVaga'
import { Arrastavel } from '../componentes/Arrastavel'
import { Carregando, Cartao, Etiqueta, Topo } from '../componentes/ui'
import type { Proposta, Vaga } from '../../lib/tipos'
import { textoProximaRodada } from '../../lib/rodada'
import { linkClaude } from '../../lib/prompt'
import { useEffect, useState } from 'react'

type Item = { vaga: Vaga; proposta: Proposta | null }

/** Todas as propostas que o Claude deixou prontas, para copiar e salvar as imagens sem abrir vaga por vaga. */
export default function Propostas() {
  const { data, isLoading, error } = useQuery({ queryKey: ['propostas'], queryFn: api.propostas, refetchInterval: 60_000 })
  if (isLoading) return <Carregando />
  if (error || !data) return <p className="py-10 text-center text-rose-400">{(error as Error)?.message ?? 'Erro'}</p>

  const prontas = data.itens.filter((i) => i.proposta && i.vaga.status === 'interessa')
  const esperando = data.itens.filter((i) => !i.proposta || i.proposta.refazer)
  const enviadas = data.itens.filter((i) => i.proposta && i.vaga.status === 'proposta_enviada')

  return (
    <>
      <Topo titulo="Propostas" />
      <ProximaRodada />
      <Grupos />
      {data.itens.length === 0 && (
        <p className="py-10 text-center text-slate-400">Marque uma vaga como Interessa e o Claude prepara a proposta e o mockup na próxima rodada.</p>
      )}

      {esperando.length > 0 && (
        <Cartao>
          <h3 className="text-sm font-medium text-slate-300">O Claude prepara na próxima rodada ({esperando.length})</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-400">
            {esperando.map((i) => (
              <li key={i.vaga.id}>
                <Link to={`/vaga/${i.vaga.id}`} className="underline decoration-slate-600">{i.vaga.traducao?.titulo ?? i.vaga.titulo}</Link>
                {i.proposta?.refazer && <span className="text-amber-300"> · outra versão</span>}
                <CancelarEspera id={i.vaga.id} />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Avisa no celular quando ficar pronta.</p>
        </Cartao>
      )}

      {prontas.length > 0 && (
        <p className="mt-3 text-center text-xs text-slate-500">Arraste: ← descarta · enviei →</p>
      )}
      {prontas.map((i) => <ItemProposta key={i.vaga.id} item={i} />)}

      {enviadas.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-slate-400">Já enviadas ({enviadas.length})</summary>
          {enviadas.map((i) => <ItemProposta key={i.vaga.id} item={i} />)}
        </details>
      )}
    </>
  )
}

function ItemProposta({ item: { vaga, proposta } }: { item: Item }) {
  const cliente = useQueryClient()
  const [aberta, setAberta] = useState(false)
  // Muda na tela na hora e manda para o servidor por trás; se der erro, volta como estava.
  const mudar = useMutation({
    mutationFn: (status: 'proposta_enviada' | 'descartada') => api.mudarStatus(vaga.id, status),
    onMutate: async (status) => {
      await cliente.cancelQueries({ queryKey: ['propostas'] })
      const antes = cliente.getQueryData<{ itens: Item[] }>(['propostas'])
      if (antes) {
        cliente.setQueryData<{ itens: Item[] }>(['propostas'], {
          itens: status === 'descartada'
            ? antes.itens.filter((i) => i.vaga.id !== vaga.id)
            : antes.itens.map((i) => (i.vaga.id === vaga.id ? { ...i, vaga: { ...i.vaga, status } } : i)),
        })
      }
      return { antes }
    },
    onError: (_e, _s, ctx) => {
      if (ctx?.antes) cliente.setQueryData(['propostas'], ctx.antes)
    },
    onSettled: () => {
      cliente.invalidateQueries({ queryKey: ['vagas'] })
      cliente.invalidateQueries({ queryKey: ['grupos'] })
    },
  })
  const cabecalho = (
    <div className="mb-3 border-b border-sky-500/20 pb-3">
      <button onClick={() => setAberta(false)} className="flex w-full items-start gap-2 text-left">
        <span className="flex-1 text-lg font-semibold leading-snug">{vaga.traducao?.titulo ?? vaga.titulo}</span>
        <span className="shrink-0 rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">▴ Fechar</span>
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <OrcamentoReais vaga={vaga} />
        {vaga.propostas != null && <Etiqueta>{vaga.propostas} propostas</Etiqueta>}
        <a {...linkExterno(vaga.url)} className="ml-auto text-sm text-sky-300 underline">Abrir na Workana</a>
      </div>
      <VerVaga vaga={vaga} />
    </div>
  )
  if (!aberta) {
    const primeira = (proposta?.texto ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(1, 2).join(' ')
    const interessa = vaga.status === 'interessa'
    return (
      <div className="mt-3">
        <Arrastavel
          onToque={() => setAberta(true)}
          onDireita={interessa ? () => mudar.mutate('proposta_enviada') : undefined}
          onEsquerda={() => mudar.mutate('descartada')}
          rotuloDireita="✓ Enviei"
          rotuloEsquerda="✕ Descartar"
        >
          <div className="cursor-pointer rounded-2xl border border-sky-500/30 bg-slate-900 p-4 active:bg-sky-500/10">
            <div className="flex items-start gap-2">
              <span className="flex-1 font-semibold leading-snug">{vaga.traducao?.titulo ?? vaga.titulo}</span>
              <span className="text-slate-400">▾</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {proposta?.valorReais != null && <Etiqueta cor="verde">{`R$ ${proposta.valorReais.toLocaleString('pt-BR')}`}</Etiqueta>}
              {proposta?.prazoDias != null && <Etiqueta>{`${proposta.prazoDias} ${proposta.prazoDias === 1 ? 'dia' : 'dias'}`}</Etiqueta>}
              {proposta && <Etiqueta cor="azul">{`${proposta.mockups.length} ${proposta.mockups.length === 1 ? 'mockup' : 'mockups'}`}</Etiqueta>}
              {vaga.propostas != null && <Etiqueta>{vaga.propostas} propostas</Etiqueta>}
            </div>
            {primeira && <p className="mt-2 line-clamp-2 text-sm text-slate-400">{primeira}</p>}
          </div>
        </Arrastavel>
      </div>
    )
  }
  return (
    <div>
      <PropostaPronta vaga={vaga} proposta={proposta} cabecalho={cabecalho} />
      {vaga.status === 'interessa' && (
        <>
          <button onClick={() => mudar.mutate('proposta_enviada')} className="mt-2 w-full rounded-xl border border-emerald-500/40 py-2.5 text-sm text-emerald-300">
            ✓ Enviei esta proposta
          </button>
          <button onClick={() => mudar.mutate('descartada')} className="mt-2 w-full rounded-xl border border-rose-500/40 py-2.5 text-sm text-rose-300">
            ✕ Cancelar proposta (vai para Descartadas)
          </button>
        </>
      )}
      <button onClick={() => setAberta(false)} className="mt-2 w-full rounded-xl bg-slate-800 py-2.5 text-sm text-slate-300">
        ▴ Fechar proposta
      </button>
    </div>
  )
}

/** Quando o Claude roda de novo (atualiza sozinho a cada 30 s). */
function ProximaRodada() {
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])
  return (
    <p className="-mt-2 mb-4 text-sm text-sky-300">
      Próxima rodada do Claude {textoProximaRodada(agora)}
      <span className="text-slate-500"> · de hora em hora, das 8h07 às 22h07</span>
    </p>
  )
}

/** Tira da fila do Claude (vai para Descartadas) antes de ele gastar uma rodada com ela. */
function CancelarEspera({ id }: { id: number }) {
  const cliente = useQueryClient()
  const m = useMutation({
    mutationFn: () => api.mudarStatus(id, 'descartada'),
    onMutate: async () => {
      await cliente.cancelQueries({ queryKey: ['propostas'] })
      const antes = cliente.getQueryData<{ itens: Item[] }>(['propostas'])
      if (antes) cliente.setQueryData<{ itens: Item[] }>(['propostas'], { itens: antes.itens.filter((i) => i.vaga.id !== id) })
      return { antes }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) cliente.setQueryData(['propostas'], ctx.antes)
    },
    onSettled: () => {
      cliente.invalidateQueries({ queryKey: ['vagas'] })
      cliente.invalidateQueries({ queryKey: ['grupos'] })
    },
  })
  return (
    <button onClick={() => m.mutate()} disabled={m.isPending} className="ml-2 text-xs text-rose-300 underline">
      {m.isPending ? 'cancelando…' : 'cancelar'}
    </button>
  )
}

/** Grupos que ele mandou o Claude fazer na hora, com o andamento. */
function Grupos() {
  const { data } = useQuery({ queryKey: ['grupos'], queryFn: api.grupos, refetchInterval: 30_000 })
  const abertos = (data?.grupos ?? []).filter((g) => g.prontas < g.total)
  if (!abertos.length) return null
  return (
    <Cartao className="mb-4">
      <h3 className="text-sm font-medium text-slate-300">Grupos em andamento</h3>
      <ul className="mt-2 space-y-2">
        {abertos.map((g) => (
          <li key={g.numero} className="flex items-center gap-2 text-sm">
            <span className="flex-1">
              Grupo {g.numero} · <span className="text-slate-400">{g.prontas} de {g.total} prontas</span>
            </span>
            <a href={linkClaude(g.pedido)} target="_blank" rel="noreferrer" className="rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-950">
              Abrir no Claude
            </a>
          </li>
        ))}
      </ul>
    </Cartao>
  )
}

/** A vaga inteira (descrição e análise do Claude) dentro da proposta, sem sair da tela. */
function VerVaga({ vaga }: { vaga: Vaga }) {
  const [ver, setVer] = useState(false)
  const t = useTraducao(vaga)
  return (
    <>
      <button onClick={() => setVer(!ver)} className="mt-3 w-full rounded-xl border border-slate-700 py-2 text-sm text-slate-300">
        {ver ? '▴ Esconder a vaga' : '▾ Ver a vaga (descrição e análise)'}
      </button>
      {ver && (
        <div className="mt-1">
          {vaga.analise && <AnaliseClaude vaga={vaga} />}
          <DescricaoVaga vaga={vaga} t={t} />
        </div>
      )}
    </>
  )
}

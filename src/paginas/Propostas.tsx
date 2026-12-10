import { linkExterno } from '../externo'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { PropostaPronta } from '../componentes/PropostaPronta'
import { AnaliseClaude, DescricaoVaga, OrcamentoReais, useTraducao } from '../componentes/PopupVaga'
import { Arrastavel } from '../componentes/Arrastavel'
import { Carregando, Cartao, Etiqueta } from '../componentes/ui'
import type { Proposta, Vaga } from '../../lib/tipos'
import { textoProximaRodada } from '../../lib/rodada'
import { liquido } from '../../lib/filtros'
import { PEDIDO_ENVIO, PEDIDO_FILA } from '../../lib/prompt'
import { copiar } from '../copiar'
import { useEffect, useState } from 'react'
import { pngDoMockup } from '../mockupPng'

type Item = { vaga: Vaga; proposta: Proposta | null }

/**
 * Etapa Propostas do fluxo da Workana (Interessa → Propostas → Enviadas): as vagas com proposta pronta,
 * para copiar e salvar as imagens. Arrastar: direita = enviei, esquerda = descartar.
 */
export function PainelPropostas() {
  const { data, isLoading, error } = useQuery({ queryKey: ['propostas'], queryFn: api.propostas, refetchInterval: 60_000 })
  // Deixa as imagens prontas em segundo plano (uma por vez), antes de você abrir a proposta.
  useEffect(() => {
    for (const i of data?.itens ?? []) {
      if (!i.proposta || i.proposta.refazer || i.vaga.status !== 'interessa') continue
      i.proposta.mockups.forEach((m, n) => { if (!m.png) pngDoMockup(i.vaga.id, n, m).catch(() => undefined) })
    }
  }, [data])
  if (isLoading) return <Carregando />
  if (error || !data) return <p className="py-10 text-center text-rose-400">{(error as Error)?.message ?? 'Erro'}</p>

  const prontas = data.itens.filter((i) => i.proposta && !i.proposta.refazer && i.vaga.status === 'interessa')
  const esperando = data.itens.filter((i) => i.vaga.status === 'interessa' && (!i.proposta || i.proposta.refazer))

  return (
    <>
      <div className="mt-4" />
      <ProximaRodada />
      <Grupos />
      <EnvioIa prontas={prontas} />
      {prontas.length === 0 && (
        <p className="py-8 text-center text-slate-400">
          Nenhuma proposta pronta agora. Quando o Claude fizer a proposta de uma vaga em Interessa, ela vem para cá.
        </p>
      )}
      {prontas.length > 0 && <p className="mt-3 text-center text-xs text-slate-500">Arraste: ← descarta · enviei →</p>}
      {prontas.map((i) => <ItemProposta key={i.vaga.id} item={i} />)}

      {esperando.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-slate-400">Esperando o Claude ({esperando.length})</summary>
          <Cartao>
            <ul className="space-y-1.5 text-sm text-slate-400">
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
              {proposta?.valorReais != null && <Etiqueta>{`Cliente paga R$ ${proposta.valorReais.toLocaleString('pt-BR')}`}</Etiqueta>}
              {proposta?.valorReais != null && <Etiqueta cor="verde">{`Você recebe R$ ${liquido(proposta.valorReais).toLocaleString('pt-BR')}`}</Etiqueta>}
              {proposta?.prazoDias != null && <Etiqueta>{`${proposta.prazoDias} ${proposta.prazoDias === 1 ? 'dia' : 'dias'}`}</Etiqueta>}
              {proposta && <Etiqueta cor="azul">{`${proposta.mockups.length} ${proposta.mockups.length === 1 ? 'mockup' : 'mockups'}`}</Etiqueta>}
              {vaga.propostas != null && <Etiqueta>{vaga.propostas} propostas</Etiqueta>}
              {proposta?.envioIa === 'fila' && <Etiqueta cor="azul">IA vai preencher</Etiqueta>}
              {proposta?.envioIa === 'preenchida' && <Etiqueta cor="verde">Preenchida · falta Enviar</Etiqueta>}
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

/**
 * Envio com IA: as propostas prontas vão para uma fila e o Claude do Chrome (no PC logado na Workana) abre cada vaga,
 * preenche texto, valor, prazo e imagens e para antes de enviar. Quem clica Enviar é o William.
 */
function EnvioIa({ prontas }: { prontas: Item[] }) {
  const cliente = useQueryClient()
  const [copiado, setCopiado] = useState(false)
  const fora = prontas.filter((i) => !i.proposta?.envioIa).map((i) => i.vaga.id)
  const naFila = prontas.filter((i) => i.proposta?.envioIa === 'fila').map((i) => i.vaga.id)
  const preenchidas = prontas.filter((i) => i.proposta?.envioIa === 'preenchida').length
  const mudar = useMutation({
    mutationFn: ({ ids, tirar }: { ids: number[]; tirar: boolean }) => api.filaEnvio(ids, tirar),
    onMutate: async ({ ids, tirar }) => {
      await cliente.cancelQueries({ queryKey: ['propostas'] })
      const antes = cliente.getQueryData<{ itens: Item[] }>(['propostas'])
      if (antes) {
        cliente.setQueryData<{ itens: Item[] }>(['propostas'], {
          itens: antes.itens.map((i) =>
            ids.includes(i.vaga.id) && i.proposta ? { ...i, proposta: { ...i.proposta, envioIa: tirar ? null : 'fila' } } : i,
          ),
        })
      }
      return { antes }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) cliente.setQueryData(['propostas'], ctx.antes)
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: ['propostas'] }),
  })
  if (!prontas.length) return null
  return (
    <Cartao className="mb-4">
      <h3 className="text-sm font-medium text-slate-200">Envio com IA</h3>
      <p className="mt-1 text-xs text-slate-500">
        O Claude do Chrome abre cada vaga na Workana e preenche texto, valor, prazo e imagens. Ele para antes de enviar: você confere e clica Enviar.
      </p>
      {fora.length > 0 && (
        <button
          onClick={() => mudar.mutate({ ids: fora, tirar: false })}
          className="mt-3 w-full rounded-xl bg-sky-400 py-2.5 text-sm font-semibold text-slate-950"
        >
          {naFila.length || preenchidas ? `Mandar mais ${fora.length}` : `Mandar ${fora.length === 1 ? 'a proposta pronta' : `as ${fora.length} prontas`}`} para o envio com IA
        </button>
      )}
      {naFila.length > 0 && (
        <>
          <p className="mt-3 text-sm text-slate-300">
            {naFila.length} {naFila.length === 1 ? 'proposta esperando' : 'propostas esperando'} o Claude do Chrome
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              onClick={async () => {
                await copiar(PEDIDO_ENVIO)
                setCopiado(true)
              }}
              className="rounded-xl bg-sky-400 py-2.5 text-sm font-semibold text-slate-950"
            >
              {copiado ? 'Copiado!' : 'Copiar super prompt'}
            </button>
            <button onClick={() => mudar.mutate({ ids: naFila, tirar: true })} className="rounded-xl bg-slate-800 py-2.5 text-sm">
              Tirar da fila
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Cole no Claude do Chrome, no PC em que você está logado na Workana.</p>
        </>
      )}
      {preenchidas > 0 && (
        <p className="mt-3 text-sm text-emerald-300">
          {preenchidas} {preenchidas === 1 ? 'preenchida' : 'preenchidas'} na Workana: falta você clicar Enviar (e arrastar para Enviei aqui, ou dizer ao Claude).
        </p>
      )}
    </Cartao>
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

/** Fila de propostas: quantas vagas esperam o Claude e o pedido para colar em qualquer Claude. */
function Grupos() {
  const { data } = useQuery({ queryKey: ['grupos'], queryFn: api.grupos, refetchInterval: 30_000 })
  const [copiado, setCopiado] = useState(false)
  const esperando = data?.fila ?? 0
  if (!esperando) return null
  return (
    <Cartao className="mb-4">
      <div className="flex items-center gap-2 text-sm">
        <span className="flex-1">
          <span className="font-medium text-slate-200">Fila de propostas</span>
          <span className="text-slate-400"> · {esperando} {esperando === 1 ? 'vaga esperando' : 'vagas esperando'} o Claude</span>
        </span>
        <button
          onClick={async () => {
            await copiar(PEDIDO_FILA)
            setCopiado(true)
          }}
          className="rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-950"
        >
          {copiado ? 'Copiado!' : 'Copiar pedido'}
        </button>
      </div>
      <p className="mt-1 text-xs text-slate-500">Sai sozinha na rodada de hora em hora, ou cole o pedido em qualquer Claude para fazer agora.</p>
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

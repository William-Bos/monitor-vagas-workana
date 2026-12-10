import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type ListaVagas } from '../api'
import { copiar } from '../copiar'
import { linkClaude, pedidoDaVaga, PEDIDO_ANALISE, PEDIDO_FILA } from '../../lib/prompt'
import { haQuantoTempo, normalizar } from '../../lib/texto'
import { orcamentoEmReais } from '../../lib/filtros'
import { ARRASTE, NOME_STATUS, rotuloGesto, type Execucao, type Gesto, type Status, type Vaga } from '../../lib/tipos'
import { Carregando, Etiqueta, Nota, Topo } from '../componentes/ui'
import { Arrastavel } from '../componentes/Arrastavel'
import { OrcamentoReais, PopupVaga } from '../componentes/PopupVaga'
import { AvisoNovidades } from '../componentes/AvisoNovidades'
import { PainelPropostas } from './Propostas'
import { MenuEtapas } from '../componentes/MenuEtapas'
import { PerguntaGanho } from '../componentes/PerguntaGanho'
import { useSearchParams } from 'react-router-dom'

const ABAS: Record<Status, string> = { ...NOME_STATUS, nova: 'Novas', proposta_enviada: 'Enviadas', aprovada: 'Aprovadas', descartada: 'Lixeira' }

/** Abas da Workana na ordem do fluxo; Propostas fica entre Interessa e Enviadas. */
type Etapa = Status | 'propostas'
const COR_ETAPA: Record<Etapa, string> = { nova: '#cbd5e1', interessa: '#facc15', propostas: '#38bdf8', proposta_enviada: '#2dd4bf', aprovada: '#4ade80', descartada: '#64748b' }
const ETAPAS: Etapa[] = ['nova', 'interessa', 'propostas', 'proposta_enviada', 'aprovada', 'descartada']

/** Filtro de data da Lixeira, pela data em que a vaga foi descartada. */
const PERIODOS = { hoje: 'Hoje', ontem: 'Ontem', tres: '3 dias', tudo: 'Tudo' } as const
type Periodo = keyof typeof PERIODOS
function noPeriodo(iso: string, p: Periodo): boolean {
  if (p === 'tudo') return true
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const d = new Date(iso).getTime()
  const dia = 86_400_000
  if (p === 'hoje') return d >= hoje.getTime()
  if (p === 'ontem') return d >= hoje.getTime() - dia && d < hoje.getTime()
  return d >= hoje.getTime() - 2 * dia
}

const ORDENS = {
  recentes: 'Mais recentes',
  melhor_nota: 'Melhor nota',
  antigas: 'Mais antigas',
  menos_propostas: 'Menos propostas',
  maior_orcamento: 'Maior orçamento',
} as const
type Ordem = keyof typeof ORDENS

/** Ordena pela data de publicação na Workana, propostas ou orçamento (em R$). */
function ordenar(vagas: Vaga[], ordem: Ordem, cotacao: number): Vaga[] {
  const data = (v: Vaga) => new Date(v.publicadaEm).getTime()
  const copia = [...vagas]
  if (ordem === 'recentes') return copia.sort((a, b) => data(b) - data(a))
  if (ordem === 'melhor_nota') return copia.sort((a, b) => (b.analise?.nota ?? -1) - (a.analise?.nota ?? -1) || data(b) - data(a))
  if (ordem === 'antigas') return copia.sort((a, b) => data(a) - data(b))
  if (ordem === 'menos_propostas') return copia.sort((a, b) => (a.propostas ?? Infinity) - (b.propostas ?? Infinity) || data(b) - data(a))
  const valor = (v: Vaga) => orcamentoEmReais(v, cotacao) ?? -1
  return copia.sort((a, b) => valor(b) - valor(a) || data(b) - data(a))
}

type Pedido = { ids: number[]; gesto: Gesto; desfazendo?: boolean }
type Ultima = { ids: number[]; desfazer: Gesto; texto: string }

/** Texto curto do que acabou de acontecer, para o aviso com "Desfazer". */
function textoDoFeito(n: number, aba: Status, gesto: Gesto): string {
  const quem = n > 1 ? `${n} vagas` : 'Vaga'
  if ('voltar' in gesto) return aba === 'descartada' ? `${quem} recuperada${n > 1 ? 's' : ''}` : `${quem} voltou um passo`
  return `${quem} em ${ABAS[gesto.status]}`
}

/** Dica de arraste da aba, montada a partir do fluxo. */
function dicaDaAba(aba: Status): string {
  const { direita, esquerda } = ARRASTE[aba]
  const limpar = (t: string) => t.replace(/^[✓✗↩]\s*/, '').toLowerCase()
  return [esquerda && `← ${limpar(rotuloGesto(aba, esquerda))}`, direita && `${limpar(rotuloGesto(aba, direita))} →`].filter(Boolean).join(' · ')
}

function SituacaoRobo({ execucao }: { execucao: Execucao | null }) {
  if (!execucao) return <p className="text-sm text-amber-300">A vigia ainda não mandou nada. Ligue a extensão no Chrome.</p>
  if (execucao.erro) {
    return (
      <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">
        Última leitura falhou {haQuantoTempo(execucao.inicio)}: {execucao.erro}
      </p>
    )
  }
  const minutos = (Date.now() - new Date(execucao.inicio).getTime()) / 60000
  return (
    <p className={`text-sm ${minutos > 45 ? 'text-amber-300' : 'text-slate-400'}`}>
      Checado {haQuantoTempo(execucao.inicio)} · {execucao.encontradas} lidas, {execucao.novas} novas
      {minutos > 45 && ' · a vigia parece parada (PC ou Chrome desligado?)'}
    </p>
  )
}

function ConteudoCartao({ vaga, selecionando, marcada }: { vaga: Vaga; selecionando: boolean; marcada: boolean }) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        marcada
          ? 'border-emerald-400 bg-emerald-950'
          : vaga.temProposta
            ? 'border-sky-400/60 bg-sky-950/40'
            : vaga.combina
              ? 'border-slate-800 bg-slate-900'
              : 'border-slate-900 bg-slate-900/60 text-slate-300'
      }`}
    >
      {vaga.status === 'interessa' && (
        <p className={`mb-2 text-xs font-semibold uppercase tracking-wide ${vaga.temProposta ? 'text-sky-300' : 'text-slate-500'}`}>
          {vaga.temProposta ? '✓ Proposta pronta · toque para ver' : '⏳ Esperando proposta do Claude'}
        </p>
      )}
      <div className="flex items-start gap-2">
        {selecionando && (
          <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border text-xs ${marcada ? 'border-emerald-400 bg-emerald-400 text-slate-950' : 'border-slate-600'}`}>
            {marcada ? '✓' : ''}
          </span>
        )}
        {vaga.analise && <Nota valor={vaga.analise.nota} />}
        <h2 className="flex-1 font-medium leading-snug">{vaga.traducao?.titulo ?? vaga.titulo}</h2>
        <span className="shrink-0 text-xs text-slate-500" title="Publicada na Workana">{haQuantoTempo(vaga.publicadaEm)}</span>
      </div>
      {vaga.analise ? (
        <p className="mt-1 line-clamp-2 text-sm text-sky-200/90">
          <span className="text-sky-400">Claude:</span> {vaga.analise.resumo}
        </p>
      ) : (
        <p className="mt-1 line-clamp-2 text-sm text-slate-400">{vaga.traducao?.descricao ?? vaga.descricao}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <OrcamentoReais vaga={vaga} />
        {vaga.valorGanho != null && <Etiqueta cor="verde">{`Ganhou ${vaga.valorGanho.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}`}</Etiqueta>}
        {vaga.temProposta && vaga.status !== 'interessa' && <Etiqueta cor="azul">Tem proposta</Etiqueta>}
        {vaga.propostas != null && <Etiqueta>{vaga.propostas} propostas</Etiqueta>}
        {vaga.urgente && <Etiqueta cor="vermelho">Urgente</Etiqueta>}
        {vaga.traducao && <Etiqueta>traduzida</Etiqueta>}
        {vaga.analise?.etiquetas.slice(0, 3).map((e) => <Etiqueta key={e} cor="azul">#{e}</Etiqueta>)}
        {!vaga.analise && (vaga.combina ? vaga.palavras.slice(0, 3).map((p) => <Etiqueta key={p} cor="ambar">{p}</Etiqueta>) : <Etiqueta>{vaga.motivo}</Etiqueta>)}
      </div>
    </div>
  )
}

export default function Lista() {
  const cliente = useQueryClient()
  useEffect(() => localStorage.setItem('area', 'workana'), [])
  const [params, setParams] = useSearchParams()
  // Propostas é a etapa entre Interessa e Enviadas: vagas em Interessa com proposta pronta.
  const verPropostas = params.get('aba') === 'propostas'
  const [aba, setAbaStatus] = useState<Status>('nova')
  function setAba(s: Etapa) {
    if (s === 'propostas') {
      setParams({ aba: 'propostas' }, { replace: true })
      setSelecionando(false)
      setMarcadas([])
      return
    }
    if (verPropostas) setParams({}, { replace: true })
    setAbaStatus(s)
  }
  const [soCombinam, setSoCombinam] = useState(() => localStorage.getItem('soCombinam') !== 'nao')
  const [busca, setBusca] = useState('')
  const [notaMinima, setNotaMinima] = useState(0)
  const [etiqueta, setEtiqueta] = useState<string | null>(null)
  const [verFiltros, setVerFiltros] = useState(false)
  const [ordem, setOrdem] = useState<Ordem>(() => {
    const salva = localStorage.getItem('ordem')
    return salva && salva in ORDENS ? (salva as Ordem) : 'recentes'
  })
  const [selecionando, setSelecionando] = useState(false)
  const [marcadas, setMarcadas] = useState<number[]>([])
  const [fila, setFila] = useState<{ vagas: { id: number; titulo: string }[]; erro?: string } | null>(null)
  // manda para a fila na hora: a tela não espera o servidor; se der erro, o aviso mostra
  const mandarParaFila = useMutation({
    mutationFn: (ids: number[]) => api.criarGrupo(ids),
    onMutate: (ids) => {
      setFila({ vagas: ids.map((id) => ({ id, titulo: tituloDe(id) })) })
      sairDaSelecao()
    },
    onError: (e) => setFila((f) => (f ? { ...f, erro: e instanceof Error ? e.message : 'Não deu para mandar' } : f)),
    onSettled: () => {
      cliente.invalidateQueries({ queryKey: ['vagas'] })
      cliente.invalidateQueries({ queryKey: ['propostas'] })
      cliente.invalidateQueries({ queryKey: ['grupos'] })
    },
  })
  const [aberta, setAberta] = useState<Vaga | null>(null)
  const tituloDe = (id: number) => {
    const v = data?.vagas.find((x) => x.id === id)
    return v?.traducao?.titulo ?? v?.titulo ?? `Vaga ${id}`
  }

  const { data, isLoading, error } = useQuery({ queryKey: ['vagas', aba], queryFn: () => api.vagas(aba), refetchInterval: 60_000 })
  const filtros = useQuery({ queryKey: ['filtros'], queryFn: api.filtros })

  const [ultima, setUltima] = useState<Ultima | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  // Muda na tela na hora; o servidor confirma depois (se falhar, volta como estava).
  const mudar = useMutation({
    mutationFn: ({ ids, gesto }: Pedido) =>
      Promise.all(ids.map((id) => ('voltar' in gesto ? api.voltarStatus(id) : api.mudarStatus(id, gesto.status, gesto.valor)))),
    onMutate: async ({ ids, gesto }) => {
      setAviso(null)
      await cliente.cancelQueries({ queryKey: ['vagas', aba] })
      const antes = cliente.getQueryData<ListaVagas>(['vagas', aba])
      if (antes) {
        const sai = antes.vagas.filter((v) => ids.includes(v.id)).length
        if (sai > 0) {
          const contagem = { ...antes.contagem }
          contagem[aba] = Math.max(0, (contagem[aba] ?? 0) - sai)
          if ('status' in gesto) contagem[gesto.status] = (contagem[gesto.status] ?? 0) + sai
          cliente.setQueryData<ListaVagas>(['vagas', aba], { ...antes, vagas: antes.vagas.filter((v) => !ids.includes(v.id)), contagem })
        }
      }
      return { antes, aba }
    },
    onSuccess: (_r, { ids, gesto, desfazendo }, ctx) => {
      if (desfazendo || !ctx) return setUltima(null)
      // Desfazer um passo para a frente = voltar; desfazer um "voltar" = ir de novo para a aba de onde saiu.
      setUltima({ ids, desfazer: 'voltar' in gesto ? { status: ctx.aba } : { voltar: true }, texto: textoDoFeito(ids.length, ctx.aba, gesto) })
    },
    onError: (e, _v, ctx) => {
      if (ctx?.antes) cliente.setQueryData(['vagas', ctx.aba], ctx.antes)
      setUltima(null)
      setAviso(`Não deu: ${(e as Error).message}`)
    },
    onSettled: () => {
      cliente.invalidateQueries({ queryKey: ['vagas'] })
      cliente.invalidateQueries({ queryKey: ['metricas'] })
    },
  })
  const [ganho, setGanho] = useState<{ ids: number[]; titulo: string } | null>(null)
  const [periodo, setPeriodo] = useState<Periodo>('tudo')
  // Aprovada pede o valor que você ganhou antes de mudar.
  const fazer = (ids: number[], gesto: Gesto) => {
    if ('status' in gesto && gesto.status === 'aprovada' && gesto.valor == null) {
      const v = data?.vagas.find((x) => x.id === ids[0])
      setGanho({ ids, titulo: v ? (v.traducao?.titulo ?? v.titulo) : '' })
      return
    }
    mudar.mutate({ ids, gesto })
  }

  // O aviso com "Desfazer" fica 6 segundos na tela.
  useEffect(() => {
    if (!ultima && !aviso) return
    const t = setTimeout(() => {
      setUltima(null)
      setAviso(null)
    }, 6000)
    return () => clearTimeout(t)
  }, [ultima, aviso])

  const termo = normalizar(busca.trim())
  const etiquetasDisponiveis = [...new Set((data?.vagas ?? []).flatMap((v) => v.analise?.etiquetas ?? []))].sort()
  const filtrosAtivos = (notaMinima > 0 ? 1 : 0) + (etiqueta ? 1 : 0)
  const vagas = ordenar(
    (data?.vagas ?? []).filter(
      (v) =>
        (!soCombinam || v.combina) &&
        (!notaMinima || (v.analise?.nota ?? -1) >= notaMinima) &&
        (!etiqueta || (v.analise?.etiquetas ?? []).includes(etiqueta)) &&
        (aba !== 'descartada' || noPeriodo(v.atualizadaEm, periodo)) &&
        (!termo || normalizar(`${v.titulo} ${v.descricao} ${v.traducao?.titulo ?? ''} ${v.traducao?.descricao ?? ''} ${v.analise?.resumo ?? ''} ${v.analise?.obs ?? ''} ${(v.analise?.pontosBons ?? []).join(' ')} ${(v.analise?.pontosRuins ?? []).join(' ')}`).includes(termo)),
    ),
    ordem,
    filtros.data?.cotacaoDolar ?? 5.5,
  )
  const escondidas = soCombinam ? (data?.vagas ?? []).filter((v) => !v.combina).length : 0

  function alternarFiltro() {
    localStorage.setItem('soCombinam', soCombinam ? 'nao' : 'sim')
    setSoCombinam(!soCombinam)
  }
  function sairDaSelecao() {
    setSelecionando(false)
    setMarcadas([])
  }
  function marcar(id: number) {
    setMarcadas((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
  }
  return (
    <>
      <Topo
        titulo={verPropostas ? 'Propostas' : ABAS[aba]}
        direita={
          <>
            <button onClick={() => (selecionando ? sairDaSelecao() : setSelecionando(true))} className="rounded-full px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800">
              {selecionando ? 'Cancelar' : 'Selecionar'}
            </button>
          </>
        }
      />
      {data && <SituacaoRobo execucao={data.execucao} />}
      <AvisoNovidades />
      {!verPropostas && aba === 'nova' && data && <PedirAnalise semAnalise={data.vagas.filter((v) => !v.analise).length} />}


      {verPropostas ? (
        <PainelPropostas />
      ) : (
      <>
      {aba === 'descartada' && (
        <div className="mt-3 flex gap-1.5">
          {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriodo(p)}
              className={`flex-1 rounded-full py-1.5 text-sm ${periodo === p ? 'bg-slate-100 font-medium text-slate-950' : 'bg-slate-800 text-slate-300'}`}
            >
              {PERIODOS[p]}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 text-sm text-slate-400">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={soCombinam} onChange={alternarFiltro} className="size-4 accent-emerald-500" />
          Só as que combinam
        </label>
        <select
          value={ordem}
          onChange={(e) => {
            const nova = e.target.value as Ordem
            localStorage.setItem('ordem', nova)
            setOrdem(nova)
          }}
          aria-label="Ordenar"
          className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-200"
        >
          {Object.entries(ORDENS).map(([k, nome]) => (
            <option key={k} value={k}>
              {nome}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-3 flex gap-2">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar no título, descrição ou obs do Claude"
          className="min-w-0 flex-1 rounded-full border border-slate-800 bg-slate-900 px-4 py-2 text-sm outline-none placeholder:text-slate-500 focus:border-slate-600"
        />
        <button
          onClick={() => setVerFiltros(!verFiltros)}
          className={`shrink-0 rounded-full border px-4 py-2 text-sm ${filtrosAtivos ? 'border-sky-500/60 text-sky-300' : 'border-slate-800 text-slate-300'}`}
        >
          Filtros{filtrosAtivos ? ` · ${filtrosAtivos}` : ''}
        </button>
      </div>
      {verFiltros && (
        <div className="mt-3 space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-3">
          <div>
            <p className="mb-1.5 text-xs text-slate-500">Nota do Claude</p>
            <div className="flex gap-1.5">
              {[0, 5, 7, 8, 9].map((n) => (
                <button key={n} onClick={() => setNotaMinima(n)} className={`flex-1 rounded-full py-1.5 text-sm ${notaMinima === n ? 'bg-slate-100 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
                  {n === 0 ? 'Todas' : `${n}+`}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs text-slate-500">Etiqueta</p>
            {etiquetasDisponiveis.length === 0 ? (
              <p className="text-sm text-slate-500">O Claude ainda não etiquetou vagas desta aba.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {etiquetasDisponiveis.map((e) => (
                  <button key={e} onClick={() => setEtiqueta(etiqueta === e ? null : e)} className={`rounded-full px-3 py-1 text-sm ${etiqueta === e ? 'bg-sky-400 text-slate-950' : 'bg-sky-500/15 text-sky-300'}`}>
                    #{e}
                  </button>
                ))}
              </div>
            )}
          </div>
          {filtrosAtivos > 0 && (
            <button onClick={() => { setNotaMinima(0); setEtiqueta(null) }} className="text-sm text-slate-400 underline">
              Limpar filtros
            </button>
          )}
        </div>
      )}
      {!selecionando && vagas.length > 0 && <p className="mt-2 text-right text-xs text-slate-500">{dicaDaAba(aba)}</p>}

      <div className={`mt-4 space-y-3 overflow-x-hidden ${selecionando ? 'pb-32' : ''}`}>
        {isLoading && <Carregando />}
        {error && !isLoading && <p className="text-rose-400">{(error as Error).message}</p>}
        {data && vagas.length === 0 && (
          <p className="py-10 text-center text-slate-500">
            Nada aqui ainda.{escondidas > 0 && ` ${escondidas} não combinam com os filtros.`}
          </p>
        )}
        {vagas.map((v) =>
          selecionando ? (
            <button key={v.id} type="button" onClick={() => marcar(v.id)} className="block w-full text-left">
              <ConteudoCartao vaga={v} selecionando marcada={marcadas.includes(v.id)} />
            </button>
          ) : (
            <Arrastavel
              key={v.id}
              onDireita={ARRASTE[aba].direita ? () => fazer([v.id], ARRASTE[aba].direita!) : undefined}
              onEsquerda={ARRASTE[aba].esquerda ? () => fazer([v.id], ARRASTE[aba].esquerda!) : undefined}
              rotuloDireita={ARRASTE[aba].direita ? rotuloGesto(aba, ARRASTE[aba].direita) : ''}
              rotuloEsquerda={ARRASTE[aba].esquerda ? rotuloGesto(aba, ARRASTE[aba].esquerda) : ''}
              onToque={() => setAberta(v)}
            >
              <ConteudoCartao vaga={v} selecionando={false} marcada={false} />
            </Arrastavel>
          ),
        )}
        {escondidas > 0 && vagas.length > 0 && (
          <button onClick={alternarFiltro} className="w-full py-3 text-sm text-slate-500">
            Mostrar mais {escondidas} que não combinam
          </button>
        )}
      </div>
      </>
      )}

      {aberta && (
        <PopupVaga
          vaga={aberta}
          fechar={() => setAberta(null)}
          fazer={(gesto) => {
            fazer([aberta.id], gesto)
            setAberta(null)
          }}
        />
      )}

      {selecionando && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-950/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <div className="mx-auto max-w-xl">
            <p className="mb-2 text-sm text-slate-400">
              {marcadas.length === 0 ? 'Toque nas vagas que você gostou.' : `${marcadas.length} selecionada${marcadas.length > 1 ? 's' : ''}`}
            </p>
            <div className="flex gap-2">
              <button
                disabled={marcadas.length === 0}
                onClick={() => mandarParaFila.mutate(marcadas)}
                className="flex-[2] rounded-xl bg-sky-400 py-3 font-semibold text-slate-950 disabled:opacity-40"
              >
                Fazer propostas
              </button>
              <button
                disabled={marcadas.length === 0}
                onClick={() => {
                  fazer(marcadas, { status: 'interessa' })
                  sairDaSelecao()
                }}
                className="flex-1 rounded-xl bg-slate-800 py-3 text-sm disabled:opacity-40"
              >
                Interessa
              </button>
            </div>
          </div>
        </div>
      )}

      {!selecionando && !ultima && !aviso && (
        <MenuEtapas
          atual={verPropostas ? 'propostas' : aba}
          escolher={(id) => {
            setAba(id as Etapa)
            window.scrollTo({ top: 0 })
          }}
          itens={ETAPAS.map((s) => ({
            id: s,
            nome: s === 'propostas' ? 'Propostas' : ABAS[s],
            n: data?.contagem[s],
            cor: COR_ETAPA[s],
            separado: s === 'descartada',
            destaque: s === 'propostas' && data?.contagem.propostas ? `${data.contagem.propostas} pronta${data.contagem.propostas > 1 ? 's' : ''}` : undefined,
          }))}
        />
      )}

      {ganho && (
        <PerguntaGanho
          titulo={ganho.titulo}
          confirmar={(valor) => {
            mudar.mutate({ ids: ganho.ids, gesto: { status: 'aprovada', valor } })
            setGanho(null)
          }}
          cancelar={() => setGanho(null)}
        />
      )}

      {fila && <FilaCriada fila={fila} fechar={() => setFila(null)} />}

      {(ultima || aviso) && !selecionando && (
        <div className="fixed inset-x-0 z-40 px-4" style={{ bottom: 'calc(max(0.5rem, calc(env(safe-area-inset-bottom) - 0.75rem)) + 4.75rem)' }}>
          <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-slate-700 bg-slate-800 py-2 pl-4 pr-2 shadow-2xl">
            <p className={`flex-1 text-sm ${aviso ? 'text-rose-300' : 'text-slate-200'}`}>{aviso ?? ultima!.texto}</p>
            {ultima && !aviso && (
              <button
                onClick={() => {
                  mudar.mutate({ ids: ultima.ids, gesto: ultima.desfazer, desfazendo: true })
                  setUltima(null)
                }}
                className="rounded-xl px-3 py-2 text-sm font-semibold text-sky-300 hover:bg-slate-700"
              >
                Desfazer
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

/** Vagas mandadas para a fila: um pedido por vaga para abrir cada uma num Claude (todas ao mesmo tempo), ou a fila inteira. */
function FilaCriada({ fila, fechar }: { fila: { vagas: { id: number; titulo: string }[]; erro?: string }; fechar: () => void }) {
  const [copiado, setCopiado] = useState<number | 'fila' | null>(null)
  const total = fila.vagas.length
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={fechar}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-5" onClick={(e) => e.stopPropagation()}>
        {fila.erro ? (
          <>
            <h2 className="text-xl font-semibold">Não foi para a fila</h2>
            <p className="mt-2 text-sm text-rose-300">{fila.erro}. Selecione de novo e tente outra vez.</p>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">Fila de propostas</p>
            <h2 className="mt-1 text-xl font-semibold">
              {total} {total === 1 ? 'vaga foi' : 'vagas foram'} para a fila
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Para fazer agora, abra cada uma num Claude: um chat por vaga, todas ao mesmo tempo.
            </p>
            <ul className="mt-3 space-y-2">
              {fila.vagas.map((v) => (
                <li key={v.id} className="rounded-xl bg-slate-950 p-3">
                  <p className="line-clamp-2 text-sm text-slate-200">{v.titulo}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <a
                      href={linkClaude(pedidoDaVaga(v.id, v.titulo))}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-sky-400 py-2 text-center text-xs font-semibold text-slate-950"
                    >
                      Abrir no Claude
                    </a>
                    <button
                      onClick={async () => {
                        await copiar(pedidoDaVaga(v.id, v.titulo))
                        setCopiado(v.id)
                      }}
                      className="rounded-lg bg-slate-800 py-2 text-xs"
                    >
                      {copiado === v.id ? 'Copiado!' : 'Copiar pedido'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {!fila.erro && (
            <button
              onClick={async () => {
                await copiar(PEDIDO_FILA)
                setCopiado('fila')
              }}
              className="rounded-xl bg-slate-800 py-3 text-sm"
            >
              {copiado === 'fila' ? 'Copiado!' : 'Copiar pedido da fila toda'}
            </button>
          )}
          <button onClick={fechar} className={`rounded-xl bg-slate-800 py-3 text-sm ${fila.erro ? 'col-span-2' : ''}`}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}

/** As análises não rodam mais sozinhas: o botão abre um Claude já com o pedido de dar nota às vagas novas. */
function PedirAnalise({ semAnalise }: { semAnalise: number }) {
  const [copiado, setCopiado] = useState(false)
  if (!semAnalise) return null
  return (
    <div className="mt-3 flex items-center gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-3">
      <p className="flex-1 text-sm text-slate-300">
        {semAnalise} {semAnalise === 1 ? 'vaga sem análise' : 'vagas sem análise'}
      </p>
      <a
        href={linkClaude(PEDIDO_ANALISE)}
        target="_blank"
        rel="noreferrer"
        className="rounded-xl bg-sky-400 px-3 py-2 text-xs font-semibold text-slate-950"
      >
        Pedir análise ao Claude
      </a>
      <button
        onClick={async () => {
          await copiar(PEDIDO_ANALISE)
          setCopiado(true)
        }}
        className="rounded-xl bg-slate-800 px-3 py-2 text-xs"
      >
        {copiado ? 'Copiado!' : 'Copiar'}
      </button>
    </div>
  )
}

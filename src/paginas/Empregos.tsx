import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type ListaEmpregos } from '../api'
import { haQuantoTempo, normalizar } from '../../lib/texto'
import {
  NOME_CONTRATO, NOME_STATUS_EMPREGO, STATUS_EMPREGO, type Emprego, type SituacaoEmpregos, type StatusEmprego,
} from '../../lib/tipos-emprego'
import { Carregando, Etiqueta, Nota, Topo } from '../componentes/ui'
import { Arrastavel } from '../componentes/Arrastavel'
import { PopupEmprego, SituacaoCandidatura } from '../componentes/PopupEmprego'

export type GestoEmprego = { status: StatusEmprego } | { voltar: true }

/** O que cada lado do arraste faz em cada aba. */
const ARRASTE: Record<StatusEmprego, { direita?: [GestoEmprego, string]; esquerda?: [GestoEmprego, string] }> = {
  nova: { direita: [{ status: 'quero' }, '✓ Quero: mandar currículo'], esquerda: [{ status: 'descartada' }, '✗ Descartar'] },
  quero: { direita: [{ status: 'enviada' }, '✓ Já me candidatei'], esquerda: [{ voltar: true }, '↩ Cancelar envio'] },
  enviada: {},
  descartada: { direita: [{ voltar: true }, '↩ Recuperar'] },
}

const ORDENS = { nota: 'Maior nota', recentes: 'Mais recentes' } as const
type Ordem = keyof typeof ORDENS

function ordenar(lista: Emprego[], ordem: Ordem) {
  const data = (e: Emprego) => new Date(e.publicadaEm).getTime()
  return [...lista].sort((a, b) =>
    ordem === 'nota' ? (b.analise?.nota ?? -1) - (a.analise?.nota ?? -1) || data(b) - data(a) : data(b) - data(a),
  )
}

function Situacao({ s }: { s: SituacaoEmpregos }) {
  const u = s.ultimaLeitura
  if (!u) return <p className="text-sm text-amber-300">A extensão ainda não leu o LinkedIn. Atualize a extensão no Chrome (versão 1.2).</p>
  if (u.erro) return <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">LinkedIn {haQuantoTempo(u.em)}: {u.erro}</p>
  const parada = Date.now() - new Date(u.em).getTime() > 45 * 60000
  return (
    <p className={`text-sm ${parada ? 'text-amber-300' : 'text-slate-400'}`}>
      LinkedIn checado {haQuantoTempo(u.em)}
      {u.busca ? ` (${u.busca})` : ''} · {u.novas} novas
      {parada && ' · a leitura parece parada (PC ou Chrome desligado?)'}
      {!s.gmail.ultimoContato && ' · Gmail ainda não conectado'}
    </p>
  )
}

function Cartao({ e }: { e: Emprego }) {
  const naoVistas = e.respostas.filter((r) => !r.vista).length
  return (
    <div className={`rounded-2xl border p-4 ${e.combina ? 'border-slate-800 bg-slate-900' : 'border-slate-900 bg-slate-900/60 text-slate-300'}`}>
      <div className="flex items-start gap-2">
        {e.analise && <Nota valor={e.analise.nota} />}
        <div className="min-w-0 flex-1">
          <h2 className="font-medium leading-snug">{e.titulo}</h2>
          <p className="truncate text-sm text-slate-400">{[e.empresa, e.local].filter(Boolean).join(' · ')}</p>
        </div>
        <span className="shrink-0 text-xs text-slate-500">{haQuantoTempo(e.publicadaEm)}</span>
      </div>
      {e.analise && (
        <p className="mt-1 line-clamp-2 text-sm text-sky-200/90">
          <span className="text-sky-400">Claude:</span> {e.analise.resumo}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {e.contrato && <Etiqueta cor={e.contrato === 'clt' ? 'cinza' : 'verde'}>{NOME_CONTRATO[e.contrato]}</Etiqueta>}
        {e.salarioTexto && <Etiqueta cor="verde">{e.salarioTexto}</Etiqueta>}
        {e.emailContato && <Etiqueta cor="azul">tem e-mail</Etiqueta>}
        {e.simplificada && <Etiqueta>Candidatura simplificada</Etiqueta>}
        {naoVistas > 0 && <Etiqueta cor="ambar">{naoVistas} resposta{naoVistas > 1 ? 's' : ''} nova{naoVistas > 1 ? 's' : ''}</Etiqueta>}
        {e.analise?.etiquetas.slice(0, 3).map((t) => <Etiqueta key={t} cor="azul">#{t}</Etiqueta>)}
        {!e.combina && <Etiqueta>{e.motivo}</Etiqueta>}
      </div>
      {e.candidatura && e.status !== 'nova' && <SituacaoCandidatura e={e} curta />}
    </div>
  )
}

export default function Empregos() {
  const cliente = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [aba, setAba] = useState<StatusEmprego>('nova')
  const [busca, setBusca] = useState('')
  const [soCombinam, setSoCombinam] = useState(() => localStorage.getItem('empregosSoCombinam') !== 'nao')
  const [ordem, setOrdem] = useState<Ordem>(() => (localStorage.getItem('empregosOrdem') === 'recentes' ? 'recentes' : 'nota'))
  const [aviso, setAviso] = useState<{ texto: string; desfazer?: () => void; erro?: boolean } | null>(null)
  const abertaId = Number(params.get('vaga')) || null

  const { data, isLoading, error } = useQuery({ queryKey: ['empregos', aba], queryFn: () => api.empregos(aba), refetchInterval: 60_000 })

  const mudar = useMutation({
    mutationFn: ({ id, gesto }: { id: number; gesto: GestoEmprego; desfazendo?: boolean }) =>
      'voltar' in gesto ? api.voltarEmprego(id) : api.mudarEmprego(id, gesto.status),
    onMutate: async ({ id }) => {
      await cliente.cancelQueries({ queryKey: ['empregos', aba] })
      const antes = cliente.getQueryData<ListaEmpregos>(['empregos', aba])
      if (antes) cliente.setQueryData<ListaEmpregos>(['empregos', aba], { ...antes, empregos: antes.empregos.filter((e) => e.id !== id) })
      return { antes }
    },
    onSuccess: (r, { id, gesto, desfazendo }) => {
      if (desfazendo) return setAviso(null)
      const texto =
        'voltar' in gesto
          ? aba === 'quero' ? 'Envio cancelado, vaga de volta em Novas' : 'Vaga recuperada'
          : gesto.status === 'quero' ? 'Em Quero: o Claude prepara e o Gmail envia' : `Vaga em ${NOME_STATUS_EMPREGO[gesto.status]}`
      // Desfazer um passo para a frente = voltar; desfazer um "voltar" = ir de novo para a aba de onde saiu
      const desfazer: GestoEmprego = 'voltar' in gesto ? { status: aba } : { voltar: true }
      setAviso({ texto, desfazer: r.ok ? () => mudar.mutate({ id, gesto: desfazer, desfazendo: true }) : undefined })
    },
    onError: (e, _v, ctx) => {
      if (ctx?.antes) cliente.setQueryData(['empregos', aba], ctx.antes)
      setAviso({ texto: `Não deu: ${(e as Error).message}`, erro: true })
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: ['empregos'] }),
  })
  const fazer = (id: number, gesto: GestoEmprego) => mudar.mutate({ id, gesto })

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 6000)
    return () => clearTimeout(t)
  }, [aviso])

  const termo = normalizar(busca.trim())
  const todas = data?.empregos ?? []
  const lista = ordenar(
    todas.filter(
      (e) =>
        (!soCombinam || e.combina || e.status !== 'nova') &&
        (!termo || normalizar(`${e.titulo} ${e.empresa ?? ''} ${e.descricao} ${e.analise?.resumo ?? ''}`).includes(termo)),
    ),
    ordem,
  )
  const escondidas = todas.length - lista.length
  const abrir = (id: number | null) => setParams(id ? { vaga: String(id) } : {}, { replace: !id })

  return (
    <>
      <Topo
        titulo="Empregos remotos"
        direita={
          <Link to="/empregos/ajustes" className="rounded-full px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800">
            Ajustes
          </Link>
        }
      />
      {data && <Situacao s={data.situacao} />}

      <nav className="sem-barra -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {STATUS_EMPREGO.map((s) => (
          <button
            key={s}
            onClick={() => setAba(s)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm transition ${aba === s ? 'bg-slate-100 font-medium text-slate-950' : 'bg-slate-800 text-slate-300'}`}
          >
            {NOME_STATUS_EMPREGO[s]}
            {data?.contagem[s] ? <span className="ml-1 opacity-60">{data.contagem[s]}</span> : null}
          </button>
        ))}
      </nav>

      <div className="mt-3 flex items-center justify-between gap-2 text-sm text-slate-400">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={soCombinam}
            onChange={() => {
              localStorage.setItem('empregosSoCombinam', soCombinam ? 'nao' : 'sim')
              setSoCombinam(!soCombinam)
            }}
            className="size-4 accent-emerald-500"
          />
          Só as que combinam
        </label>
        <select
          value={ordem}
          onChange={(ev) => {
            localStorage.setItem('empregosOrdem', ev.target.value)
            setOrdem(ev.target.value as Ordem)
          }}
          aria-label="Ordenar"
          className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-200"
        >
          {Object.entries(ORDENS).map(([k, nome]) => <option key={k} value={k}>{nome}</option>)}
        </select>
      </div>
      <input
        value={busca}
        onChange={(ev) => setBusca(ev.target.value)}
        placeholder="Buscar cargo, empresa ou texto"
        className="mt-3 w-full rounded-full border border-slate-800 bg-slate-900 px-4 py-2 text-sm outline-none placeholder:text-slate-500 focus:border-slate-600"
      />
      {lista.length > 0 && (ARRASTE[aba].direita || ARRASTE[aba].esquerda) && (
        <p className="mt-2 text-right text-xs text-slate-500">
          {[ARRASTE[aba].esquerda && `← ${ARRASTE[aba].esquerda![1].replace(/^[✓✗↩]\s*/, '')}`, ARRASTE[aba].direita && `${ARRASTE[aba].direita![1].replace(/^[✓✗↩]\s*/, '')} →`]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      <div className="mt-4 space-y-3 overflow-x-hidden">
        {isLoading && <Carregando />}
        {error && !isLoading && <p className="text-rose-400">{(error as Error).message}</p>}
        {data && lista.length === 0 && (
          <p className="py-10 text-center text-slate-500">Nada aqui ainda.{escondidas > 0 && ` ${escondidas} não combinam com os filtros.`}</p>
        )}
        {lista.map((e) => {
          const { direita, esquerda } = ARRASTE[aba]
          return (
            <Arrastavel
              key={e.id}
              onDireita={direita ? () => fazer(e.id, direita[0]) : undefined}
              onEsquerda={esquerda ? () => fazer(e.id, esquerda[0]) : undefined}
              rotuloDireita={direita?.[1] ?? ''}
              rotuloEsquerda={esquerda?.[1] ?? ''}
              onToque={() => abrir(e.id)}
            >
              <Cartao e={e} />
            </Arrastavel>
          )
        })}
        {soCombinam && escondidas > 0 && lista.length > 0 && (
          <button onClick={() => setSoCombinam(false)} className="w-full py-3 text-sm text-slate-500">
            Mostrar mais {escondidas} que não combinam
          </button>
        )}
      </div>

      {abertaId && (
        <PopupEmprego
          id={abertaId}
          fechar={() => abrir(null)}
          fazer={(gesto) => {
            fazer(abertaId, gesto)
            abrir(null)
          }}
        />
      )}

      {aviso && (
        <div className="fixed inset-x-0 z-40 px-4" style={{ bottom: 'calc(max(0.5rem, calc(env(safe-area-inset-bottom) - 0.75rem)) + 4.75rem)' }}>
          <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-slate-700 bg-slate-800 py-2 pl-4 pr-2 shadow-2xl">
            <p className={`flex-1 text-sm ${aviso.erro ? 'text-rose-300' : 'text-slate-200'}`}>{aviso.texto}</p>
            {aviso.desfazer && (
              <button onClick={aviso.desfazer} className="rounded-xl px-3 py-2 text-sm font-semibold text-sky-300 hover:bg-slate-700">
                Desfazer
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

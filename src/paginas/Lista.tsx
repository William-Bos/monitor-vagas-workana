import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { copiar } from '../copiar'
import { montarPromptVarias } from '../../lib/prompt'
import { haQuantoTempo } from '../../lib/texto'
import { NOME_STATUS, STATUS, type Execucao, type Status, type Vaga } from '../../lib/tipos'
import { Carregando, Etiqueta, Topo } from '../componentes/ui'

const ABAS: Record<Status, string> = { ...NOME_STATUS, nova: 'Novas', proposta_enviada: 'Enviadas', descartada: 'Descartadas' }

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

function CartaoVaga({ vaga, selecionando, marcada, alternar }: { vaga: Vaga; selecionando: boolean; marcada: boolean; alternar: () => void }) {
  const classe = `block w-full text-left rounded-2xl border p-4 transition active:scale-[0.99] ${
    marcada ? 'border-emerald-400 bg-emerald-500/10' : vaga.combina ? 'border-slate-800 bg-slate-900' : 'border-slate-900 bg-slate-900/40 opacity-70'
  }`
  const conteudo = <ConteudoCartao vaga={vaga} selecionando={selecionando} marcada={marcada} />
  return selecionando ? (
    <button type="button" onClick={alternar} className={classe}>{conteudo}</button>
  ) : (
    <Link to={`/vaga/${vaga.id}`} className={classe}>{conteudo}</Link>
  )
}

function ConteudoCartao({ vaga, selecionando, marcada }: { vaga: Vaga; selecionando: boolean; marcada: boolean }) {
  return (
    <>
      <div className="flex items-start gap-2">
        {selecionando && (
          <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border text-xs ${marcada ? 'border-emerald-400 bg-emerald-400 text-slate-950' : 'border-slate-600'}`}>
            {marcada ? '✓' : ''}
          </span>
        )}
        <h2 className="flex-1 font-medium leading-snug">{vaga.titulo}</h2>
        <span className="shrink-0 text-xs text-slate-500">{haQuantoTempo(vaga.encontradaEm)}</span>
      </div>
      <p className="mt-1 line-clamp-2 text-sm text-slate-400">{vaga.descricao}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {vaga.orcamentoTexto && <Etiqueta cor="verde">{vaga.orcamentoTexto}</Etiqueta>}
        {vaga.propostas != null && <Etiqueta>{vaga.propostas} propostas</Etiqueta>}
        {vaga.urgente && <Etiqueta cor="vermelho">Urgente</Etiqueta>}
        {vaga.combina ? (
          vaga.palavras.slice(0, 3).map((p) => <Etiqueta key={p} cor="ambar">{p}</Etiqueta>)
        ) : (
          <Etiqueta>{vaga.motivo}</Etiqueta>
        )}
      </div>
    </>
  )
}

export default function Lista() {
  const [aba, setAba] = useState<Status>('nova')
  const [soCombinam, setSoCombinam] = useState(() => localStorage.getItem('soCombinam') !== 'nao')
  const [selecionando, setSelecionando] = useState(false)
  const [marcadas, setMarcadas] = useState<number[]>([])
  const [copiado, setCopiado] = useState(false)
  const cliente = useQueryClient()
  const filtros = useQuery({ queryKey: ['filtros'], queryFn: api.filtros, enabled: selecionando })
  const marcarInteressa = useMutation({
    mutationFn: (ids: number[]) => Promise.all(ids.map((id) => api.mudarStatus(id, 'interessa'))),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ['vagas'] })
      sairDaSelecao()
    },
  })
  const { data, isLoading, error } = useQuery({
    queryKey: ['vagas', aba],
    queryFn: () => api.vagas(aba),
    refetchInterval: 60_000,
  })

  const vagas = (data?.vagas ?? []).filter((v) => !soCombinam || v.combina)
  const escondidas = (data?.vagas.length ?? 0) - vagas.length

  function sairDaSelecao() {
    setSelecionando(false)
    setMarcadas([])
  }

  function marcar(id: number) {
    setMarcadas((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
  }

  async function copiarSelecionadas() {
    const escolhidas = (data?.vagas ?? []).filter((v) => marcadas.includes(v.id))
    await copiar(montarPromptVarias(escolhidas, filtros.data?.perfil ?? ''))
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  function alternar() {
    localStorage.setItem('soCombinam', soCombinam ? 'nao' : 'sim')
    setSoCombinam(!soCombinam)
  }

  return (
    <>
      <Topo
        titulo="Vagas de TI"
        direita={
          <>
          <button
            onClick={() => (selecionando ? sairDaSelecao() : setSelecionando(true))}
            className="rounded-full px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
          >
            {selecionando ? 'Cancelar' : 'Selecionar'}
          </button>
          <Link to="/ajustes" className="rounded-full p-2 text-slate-300 hover:bg-slate-800" aria-label="Ajustes">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" strokeLinecap="round" />
              <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
            </svg>
          </Link>
          </>
        }
      />
      {data && <SituacaoRobo execucao={data.execucao} />}

      <nav className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {STATUS.map((s) => (
          <button
            key={s}
            onClick={() => setAba(s)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm ${
              aba === s ? 'bg-slate-100 font-medium text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {ABAS[s]}
            {data?.contagem[s] ? <span className="ml-1 opacity-60">{data.contagem[s]}</span> : null}
          </button>
        ))}
      </nav>

      <label className="mt-3 flex items-center gap-2 text-sm text-slate-400">
        <input type="checkbox" checked={soCombinam} onChange={alternar} className="size-4 accent-emerald-500" />
        Só as que combinam com meus filtros
      </label>

      <div className={`mt-4 space-y-3 ${selecionando ? 'pb-32' : ''}`}>
        {isLoading && <Carregando />}
        {error && !isLoading && <p className="text-rose-400">{(error as Error).message}</p>}
        {data && vagas.length === 0 && (
          <p className="py-10 text-center text-slate-500">
            Nada aqui ainda.
            {escondidas > 0 && ` ${escondidas} não combinam com os filtros.`}
          </p>
        )}
        {vagas.map((v) => (
          <CartaoVaga key={v.id} vaga={v} selecionando={selecionando} marcada={marcadas.includes(v.id)} alternar={() => marcar(v.id)} />
        ))}
        {escondidas > 0 && vagas.length > 0 && (
          <button onClick={alternar} className="w-full py-3 text-sm text-slate-500">
            Mostrar mais {escondidas} que não combinam
          </button>
        )}
      </div>

      {selecionando && (
        <div className="fixed inset-x-0 bottom-0 border-t border-slate-800 bg-slate-950/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <div className="mx-auto max-w-xl">
            <p className="mb-2 text-sm text-slate-400">
              {marcadas.length === 0 ? 'Toque nas vagas que você gostou.' : `${marcadas.length} selecionada${marcadas.length > 1 ? 's' : ''}`}
            </p>
            <div className="flex gap-2">
              <button
                disabled={marcadas.length === 0 || !filtros.data}
                onClick={copiarSelecionadas}
                className={`flex-[2] rounded-xl py-3 font-semibold text-slate-950 disabled:opacity-40 ${copiado ? 'bg-emerald-300' : 'bg-emerald-500'}`}
              >
                {copiado ? 'Copiado! Cole no Claude' : 'Copiar prompt'}
              </button>
              <button
                disabled={marcadas.length === 0 || marcarInteressa.isPending}
                onClick={() => marcarInteressa.mutate(marcadas)}
                className="flex-1 rounded-xl bg-slate-800 py-3 text-sm disabled:opacity-40"
              >
                Interessa
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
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

function CartaoVaga({ vaga }: { vaga: Vaga }) {
  return (
    <Link
      to={`/vaga/${vaga.id}`}
      className={`block rounded-2xl border p-4 transition active:scale-[0.99] ${
        vaga.combina ? 'border-slate-800 bg-slate-900' : 'border-slate-900 bg-slate-900/40 opacity-70'
      }`}
    >
      <div className="flex items-start gap-2">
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
    </Link>
  )
}

export default function Lista() {
  const [aba, setAba] = useState<Status>('nova')
  const [soCombinam, setSoCombinam] = useState(() => localStorage.getItem('soCombinam') !== 'nao')
  const { data, isLoading, error } = useQuery({
    queryKey: ['vagas', aba],
    queryFn: () => api.vagas(aba),
    refetchInterval: 60_000,
  })

  const vagas = (data?.vagas ?? []).filter((v) => !soCombinam || v.combina)
  const escondidas = (data?.vagas.length ?? 0) - vagas.length

  function alternar() {
    localStorage.setItem('soCombinam', soCombinam ? 'nao' : 'sim')
    setSoCombinam(!soCombinam)
  }

  return (
    <>
      <Topo
        titulo="Vagas de TI"
        direita={
          <Link to="/ajustes" className="rounded-full p-2 text-slate-300 hover:bg-slate-800" aria-label="Ajustes">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" strokeLinecap="round" />
              <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
            </svg>
          </Link>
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

      <div className="mt-4 space-y-3">
        {isLoading && <Carregando />}
        {error && !isLoading && <p className="text-rose-400">{(error as Error).message}</p>}
        {data && vagas.length === 0 && (
          <p className="py-10 text-center text-slate-500">
            Nada aqui ainda.
            {escondidas > 0 && ` ${escondidas} não combinam com os filtros.`}
          </p>
        )}
        {vagas.map((v) => <CartaoVaga key={v.id} vaga={v} />)}
        {escondidas > 0 && vagas.length > 0 && (
          <button onClick={alternar} className="w-full py-3 text-sm text-slate-500">
            Mostrar mais {escondidas} que não combinam
          </button>
        )}
      </div>
    </>
  )
}

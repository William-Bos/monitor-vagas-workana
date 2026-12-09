import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { copiar } from '../copiar'
import { haQuantoTempo } from '../../lib/texto'
import {
  NOME_CONTRATO, NOME_MODALIDADE, NOME_RESPOSTA, NOME_SITUACAO, NOME_STATUS_EMPREGO, type Emprego, type TipoResposta,
} from '../../lib/tipos-emprego'
import { Etiqueta, Nota } from './ui'
import type { GestoEmprego } from '../paginas/Empregos'

const COR_RESPOSTA: Record<TipoResposta, 'verde' | 'ambar' | 'vermelho' | 'azul' | 'cinza'> = {
  entrevista: 'verde', teste: 'verde', pedido_info: 'ambar', recusa: 'vermelho', visualizada: 'azul', recebida: 'cinza', outro: 'cinza',
}

function minutosAte(iso: string | null) {
  return iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 60000)) : 0
}

/** Onde está a candidatura: preparando, na fila do Gmail (sai em X min), pelo site, enviada. */
export function SituacaoCandidatura({ e, curta }: { e: Emprego; curta?: boolean }) {
  const c = e.candidatura
  if (!c) return null
  const cor =
    c.situacao === 'enviada' ? 'text-emerald-300' : c.situacao === 'erro' ? 'text-rose-300' : c.situacao === 'pelo_site' ? 'text-amber-300' : 'text-sky-300'
  let texto: string = NOME_SITUACAO[c.situacao]
  if (c.situacao === 'na_fila') {
    const min = minutosAte(c.enviarApos)
    texto = `Vai para ${c.para} ${min > 0 ? `em ~${min} min (ainda dá para cancelar)` : 'na próxima rodada do Gmail'}`
  }
  if (c.situacao === 'enviada' && c.enviadaEm) texto = `${c.para ? `Enviado para ${c.para}` : 'Você se candidatou'} ${haQuantoTempo(c.enviadaEm)}`
  if (c.situacao === 'erro' && c.erro) texto = `Erro no envio: ${c.erro}`
  return <p className={`${curta ? 'mt-2' : ''} text-sm ${cor}`}>{texto}</p>
}

function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button
      onClick={async () => {
        await copiar(texto)
        setOk(true)
        setTimeout(() => setOk(false), 2000)
      }}
      className={`rounded-xl py-2.5 text-sm ${ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800'}`}
    >
      {ok ? 'Copiado!' : rotulo}
    </button>
  )
}

export function PopupEmprego({ id, fechar, fazer }: { id: number; fechar: () => void; fazer: (g: GestoEmprego) => void }) {
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['emprego', id], queryFn: () => api.emprego(id), refetchInterval: 30_000 })
  const [verEmail, setVerEmail] = useState(false)
  const detalhe = useMutation({ mutationFn: () => api.detalheEmprego(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['emprego', id] }) })
  const traduzir = useMutation({ mutationFn: () => api.traduzirEmprego(data?.emprego ?? { id, titulo: '', descricao: '' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['emprego', id] }) })
  const [original, setOriginal] = useState(false)

  useEffect(() => {
    const esc = (ev: KeyboardEvent) => ev.key === 'Escape' && fechar()
    window.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', esc)
      document.body.style.overflow = ''
    }
  }, [fechar])
  useEffect(() => {
    if (data) qc.invalidateQueries({ queryKey: ['empregos'] }) // respostas viraram "vistas"
  }, [data, qc])

  const e = data?.emprego
  const c = e?.candidatura
  const assunto = c?.assunto ?? e?.analise?.emailAssunto
  const corpo = c?.corpo ?? e?.analise?.emailCorpo
  const temCurriculo = Boolean(c?.curriculoMd ?? e?.analise?.curriculoMd)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onClick={fechar}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(ev) => ev.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        <div className="overflow-y-auto p-5">
          <div className="flex items-start gap-3">
            {e?.analise && <Nota valor={e.analise.nota} grande />}
            <div className="flex-1">
              <h2 className="text-xl font-semibold leading-snug">{(e?.traducao && !original ? e.traducao.titulo : e?.titulo) ?? (error ? 'Não abriu' : 'Carregando…')}</h2>
              {e && <p className="text-sm text-slate-400">{[e.empresa, e.local].filter(Boolean).join(' · ')}</p>}
            </div>
            <button onClick={fechar} className="-mr-2 -mt-1 rounded-full p-2 text-slate-400 hover:bg-slate-800" aria-label="Fechar">
              ✕
            </button>
          </div>
          {error && <p className="mt-3 text-rose-300">{(error as Error).message}</p>}
          {e && (
            <>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {e.modalidade && <Etiqueta cor={e.modalidade === 'remoto' ? 'verde' : 'cinza'}>{NOME_MODALIDADE[e.modalidade]}</Etiqueta>}
                {e.contrato && <Etiqueta cor={e.contrato === 'clt' ? 'cinza' : 'verde'}>{NOME_CONTRATO[e.contrato]}</Etiqueta>}
                {e.nivel && <Etiqueta>{e.nivel}</Etiqueta>}
                {e.salarioTexto && <Etiqueta cor="verde">{e.salarioTexto}</Etiqueta>}
                <Etiqueta>{`Publicada ${haQuantoTempo(e.publicadaEm)}`}</Etiqueta>
                <Etiqueta cor={e.status === 'nova' ? 'cinza' : 'ambar'}>{NOME_STATUS_EMPREGO[e.status]}</Etiqueta>
              </div>
              {!e.combina && <p className="mt-2 text-sm text-slate-500">✗ {e.motivo}</p>}

              {e.respostas.length > 0 && (
                <section className="mt-4 space-y-2">
                  <h3 className="text-sm font-medium text-slate-300">Respostas</h3>
                  {e.respostas.map((r) => (
                    <div key={r.id} className="rounded-2xl border border-slate-800 bg-slate-950/50 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Etiqueta cor={COR_RESPOSTA[r.tipo]}>{NOME_RESPOSTA[r.tipo]}{r.confirmada ? '' : '?'}</Etiqueta>
                        <span className="text-xs text-slate-500">{haQuantoTempo(r.recebidaEm)}</span>
                      </div>
                      <p className="mt-1 text-sm font-medium">{r.assunto}</p>
                      <p className="text-xs text-slate-500">{r.de}</p>
                      {r.resumo && <p className="mt-1 text-sm text-sky-200">{r.resumo}</p>}
                      <p className="mt-1 line-clamp-4 whitespace-pre-line text-sm text-slate-400">{r.trecho}</p>
                    </div>
                  ))}
                </section>
              )}

              {c && (
                <section className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/50 p-3">
                  <h3 className="text-sm font-medium text-slate-300">Candidatura</h3>
                  <SituacaoCandidatura e={e} />
                </section>
              )}

              {e.analise && (
                <section className="mt-4 rounded-2xl border border-sky-500/20 bg-sky-500/5 p-3">
                  <p className="text-sm text-sky-200">
                    <span className="text-sky-400">Claude:</span> {e.analise.resumo}
                  </p>
                  {e.analise.pontosBons.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-sm text-emerald-200/90">{e.analise.pontosBons.map((p) => <li key={p}>+ {p}</li>)}</ul>
                  )}
                  {e.analise.pontosRuins.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-sm text-rose-200/90">{e.analise.pontosRuins.map((p) => <li key={p}>− {p}</li>)}</ul>
                  )}
                </section>
              )}

              {corpo && (
                <section className="mt-4">
                  <button onClick={() => setVerEmail(!verEmail)} className="text-sm text-slate-300 underline">
                    {verEmail ? 'Esconder' : 'Ver'} e-mail/carta que o Claude escreveu
                  </button>
                  {verEmail && (
                    <div className="mt-2 rounded-2xl bg-slate-950/60 p-3 text-sm">
                      <p className="font-medium">{assunto}</p>
                      <p className="mt-2 whitespace-pre-line text-slate-300">{corpo}</p>
                    </div>
                  )}
                </section>
              )}

              <section className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium text-slate-300">Descrição</h3>
                  {e.traducao ? (
                    <button onClick={() => setOriginal(!original)} className="text-sm text-sky-300 underline">
                      {original ? 'Ver em português' : 'Ver original'}
                    </button>
                  ) : (
                    e.descricao && (
                      <button onClick={() => traduzir.mutate()} disabled={traduzir.isPending} className="rounded-full bg-slate-800 px-3 py-1 text-sm">
                        {traduzir.isPending ? 'Traduzindo…' : 'Traduzir'}
                      </button>
                    )
                  )}
                </div>
                {traduzir.error && <p className="mt-1 text-sm text-rose-300">{(traduzir.error as Error).message}</p>}
                {e.descricao ? (
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-300">{e.traducao && !original ? e.traducao.descricao : e.descricao}</p>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">
                    A extensão ainda não leu a página desta vaga.{' '}
                    <button onClick={() => detalhe.mutate()} disabled={detalhe.isPending} className="underline">
                      {detalhe.isSuccess ? 'Pedido: chega na próxima rodada' : 'Buscar agora'}
                    </button>
                  </p>
                )}
              </section>
            </>
          )}
        </div>
        {e && (
          <div className="space-y-2 border-t border-slate-800 bg-slate-950/60 p-4">
            <div className="grid grid-cols-2 gap-2">
              <a href={e.candidaturaUrl ?? e.url} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-800 py-2.5 text-center text-sm">
                {e.candidaturaUrl ? 'Abrir site da vaga' : 'Abrir no LinkedIn'}
              </a>
              {temCurriculo ? (
                <a href={`/api/curriculo?id=${e.id}`} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-800 py-2.5 text-center text-sm">
                  Currículo adaptado (PDF)
                </a>
              ) : (
                <span className="rounded-xl bg-slate-800/50 py-2.5 text-center text-sm text-slate-500">Currículo: Claude ainda não fez</span>
              )}
              {corpo && <BotaoCopiar texto={corpo} rotulo="Copiar carta" />}
              {e.candidaturaUrl && <a href={e.url} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-800 py-2.5 text-center text-sm">Ver no LinkedIn</a>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {e.status === 'nova' && (
                <>
                  <button onClick={() => fazer({ status: 'descartada' })} className="rounded-xl border border-rose-500/40 py-2.5 text-sm text-rose-300">✗ Descartar</button>
                  <button onClick={() => fazer({ status: 'quero' })} className="rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950">✓ Quero</button>
                </>
              )}
              {e.status === 'quero' && (
                <>
                  <button onClick={() => fazer({ voltar: true })} className="rounded-xl border border-sky-500/40 py-2.5 text-sm text-sky-300">↩ Cancelar envio</button>
                  <button onClick={() => fazer({ status: 'enviada' })} className="rounded-xl border border-emerald-500/40 py-2.5 text-sm text-emerald-300">✓ Já me candidatei</button>
                </>
              )}
              {e.status === 'descartada' && (
                <button onClick={() => fazer({ voltar: true })} className="col-span-2 rounded-xl border border-sky-500/40 py-2.5 text-sm text-sky-300">↩ Recuperar</button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { copiar } from '../copiar'
import { linkClaude, montarPrompt } from '../../lib/prompt'
import { haQuantoTempo } from '../../lib/texto'
import { NOME_STATUS, PODE_VOLTAR, PROXIMOS, ROTULO_ACAO, type Gesto, type Vaga } from '../../lib/tipos'
import { Etiqueta, Nota } from './ui'

export function PopupVaga({ vaga, fechar, fazer }: { vaga: Vaga; fechar: () => void; fazer: (g: Gesto) => void }) {
  const [copiado, setCopiado] = useState(false)
  const { data: filtros } = useQuery({ queryKey: ['filtros'], queryFn: api.filtros })
  const prompt = montarPrompt(vaga, filtros?.perfil ?? '')

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && fechar()
    window.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', esc)
      document.body.style.overflow = ''
    }
  }, [fechar])

  async function copiarPrompt() {
    await copiar(prompt)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onClick={fechar}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        <div className="overflow-y-auto p-5">
          <div className="flex items-start gap-3">
            <h2 className="flex-1 text-xl font-semibold leading-snug">{vaga.titulo}</h2>
            <button onClick={fechar} className="-mr-2 -mt-1 rounded-full p-2 text-slate-400 hover:bg-slate-800" aria-label="Fechar">
              ✕
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {vaga.orcamentoTexto && <Etiqueta cor="verde">{vaga.orcamentoTexto}</Etiqueta>}
            {vaga.propostas != null && <Etiqueta>{vaga.propostas} propostas</Etiqueta>}
            {vaga.pais && <Etiqueta>{vaga.pais}</Etiqueta>}
            {vaga.pagamentoVerificado && <Etiqueta cor="verde">Pagamento verificado</Etiqueta>}
            <Etiqueta>{`Publicada ${haQuantoTempo(vaga.publicadaEm)}`}</Etiqueta>
            <Etiqueta cor={vaga.status === 'nova' ? 'cinza' : 'ambar'}>{NOME_STATUS[vaga.status]}</Etiqueta>
          </div>
          <p className={`mt-2 text-sm ${vaga.combina ? 'text-amber-300' : 'text-slate-500'}`}>
            {vaga.combina ? '✓ ' : '✗ '}
            {vaga.motivo}
          </p>
          {vaga.analise && <AnaliseClaude vaga={vaga} />}
          <p className="mt-4 whitespace-pre-wrap leading-relaxed text-slate-200">{vaga.descricao}</p>
          {vaga.habilidades.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {vaga.habilidades.map((h) => <Etiqueta key={h}>{h}</Etiqueta>)}
            </div>
          )}
        </div>
        <div className="space-y-2 border-t border-slate-800 bg-slate-950/60 p-4">
          <button
            onClick={copiarPrompt}
            disabled={!filtros}
            className={`w-full rounded-2xl py-3.5 font-semibold text-slate-950 transition ${copiado ? 'bg-emerald-300' : 'bg-emerald-500'}`}
          >
            {copiado ? 'Copiado! Agora cole no Claude' : 'Copiar prompt para o Claude'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <a href={linkClaude(prompt)} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-800 py-2.5 text-center text-sm">
              Abrir no Claude
            </a>
            <a href={vaga.url} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-800 py-2.5 text-center text-sm">
              Ver na Workana
            </a>
          </div>
          <BotoesDoFluxo vaga={vaga} fazer={fazer} />
        </div>
      </div>
    </div>
  )
}

const COR_ACAO: Record<string, string> = {
  descartada: 'border-rose-500/40 text-rose-300',
  interessa: 'border-emerald-500/40 text-emerald-300',
  proposta_enviada: 'border-emerald-500/40 text-emerald-300',
}

/** Só os botões que fazem sentido no passo em que a vaga está. */
export function BotoesDoFluxo({ vaga, fazer, ocupado }: { vaga: Vaga; fazer: (g: Gesto) => void; ocupado?: boolean }) {
  const voltar = PODE_VOLTAR[vaga.status]
  const botoes = [
    ...(voltar ? [{ chave: 'voltar', rotulo: voltar, gesto: { voltar: true } as Gesto, cor: 'border-sky-500/40 text-sky-300' }] : []),
    ...PROXIMOS[vaga.status].map((s) => ({ chave: s, rotulo: ROTULO_ACAO[s], gesto: { status: s } as Gesto, cor: COR_ACAO[s] ?? 'border-slate-700' })),
  ]
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${botoes.length}, minmax(0, 1fr))` }}>
      {botoes.map((b) => (
        <button key={b.chave} disabled={ocupado} onClick={() => fazer(b.gesto)} className={`rounded-xl border py-2.5 text-sm ${b.cor}`}>
          {b.rotulo}
        </button>
      ))}
    </div>
  )
}

/** O que o Claude gravou sobre a vaga: nota, porquê, obs, etiquetas e rascunho. */
export function AnaliseClaude({ vaga }: { vaga: Vaga }) {
  const a = vaga.analise!
  const [copiado, setCopiado] = useState(false)
  const extras = [
    a.tipo,
    a.esforcoHoras != null ? `~${a.esforcoHoras} h` : null,
    a.precoSugerido != null ? `sugere R$ ${a.precoSugerido.toLocaleString('pt-BR')}` : null,
  ].filter(Boolean)
  return (
    <div className="mt-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4">
      <div className="flex items-start gap-3">
        <Nota valor={a.nota} grande />
        <div className="flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-sky-400">Análise do Claude</p>
          <p className="mt-0.5 text-sm text-slate-100">{a.resumo}</p>
          {extras.length > 0 && <p className="mt-1 text-xs text-slate-400">{extras.join(' · ')}</p>}
        </div>
      </div>
      {a.obs && (
        <div className="mt-3">
          <p className="text-xs text-slate-500">Obs.</p>
          <p className="whitespace-pre-wrap text-sm text-slate-200">{a.obs}</p>
        </div>
      )}
      {a.risco && <p className="mt-2 text-sm text-amber-300">⚠ {a.risco}</p>}
      {a.etiquetas.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {a.etiquetas.map((e) => <Etiqueta key={e} cor="azul">#{e}</Etiqueta>)}
        </div>
      )}
      {a.rascunho && (
        <button
          onClick={async () => {
            await copiar(a.rascunho!)
            setCopiado(true)
            setTimeout(() => setCopiado(false), 2500)
          }}
          className="mt-3 w-full rounded-xl border border-sky-500/40 py-2.5 text-sm text-sky-300"
        >
          {copiado ? 'Rascunho copiado!' : 'Copiar rascunho de proposta'}
        </button>
      )}
      <p className="mt-2 text-right text-[11px] text-slate-500">analisada {haQuantoTempo(a.criadaEm)}</p>
    </div>
  )
}

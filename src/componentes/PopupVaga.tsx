import { linkExterno } from '../externo'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { copiar } from '../copiar'
import { linkClaude, montarPrompt } from '../../lib/prompt'
import { haQuantoTempo } from '../../lib/texto'
import { detectarIdioma } from '../../lib/idioma'
import { faixaEmReais, precoBonito, sugerirPreco } from '../../lib/filtros'
import { NOME_STATUS, PODE_VOLTAR, PROXIMOS, ROTULO_ACAO, type Gesto, type Traducao, type Vaga } from '../../lib/tipos'
import { Etiqueta, Nota } from './ui'
import { PerguntaGanho } from './PerguntaGanho'
import { CopiarOutraIA } from './CopiarOutraIA'

export function PopupVaga({ vaga, fechar, fazer }: { vaga: Vaga; fechar: () => void; fazer: (g: Gesto) => void }) {
  const [copiado, setCopiado] = useState(false)
  const t = useTraducao(vaga)
  const { data: filtros } = useQuery({ queryKey: ['filtros'], queryFn: api.filtros })
  const prompt = montarPrompt(vaga, filtros?.perfil ?? '', filtros)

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
            <h2 className="flex-1 text-xl font-semibold leading-snug">{t.titulo}</h2>
            <button onClick={fechar} className="-mr-2 -mt-1 rounded-full p-2 text-slate-400 hover:bg-slate-800" aria-label="Fechar">
              ✕
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <OrcamentoReais vaga={vaga} />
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
          {vaga.temProposta && (
            <Link to={`/vaga/${vaga.id}`} className="mt-4 block rounded-2xl bg-sky-400 py-3 text-center font-semibold text-slate-950">
              Ver proposta e mockup prontos
            </Link>
          )}
          <QuadroPreco vaga={vaga} />
          {vaga.analise && <AnaliseClaude vaga={vaga} />}
          <DescricaoVaga vaga={vaga} t={t} />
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
            <a {...linkExterno(vaga.url)} className="rounded-xl bg-slate-800 py-2.5 text-center text-sm">
              Ver na Workana
            </a>
          </div>
          <CopiarOutraIA vaga={vaga} />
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
  aprovada: 'border-emerald-400 bg-emerald-400/10 text-emerald-200',
}

/** Só os botões que fazem sentido no passo em que a vaga está. */
export function BotoesDoFluxo({ vaga, fazer, ocupado }: { vaga: Vaga; fazer: (g: Gesto) => void; ocupado?: boolean }) {
  const [perguntar, setPerguntar] = useState(false)
  const voltar = PODE_VOLTAR[vaga.status]
  const botoes = [
    ...(voltar ? [{ chave: 'voltar', rotulo: voltar, gesto: { voltar: true } as Gesto, cor: 'border-sky-500/40 text-sky-300' }] : []),
    ...PROXIMOS[vaga.status].map((s) => ({ chave: s, rotulo: ROTULO_ACAO[s], gesto: { status: s } as Gesto, cor: COR_ACAO[s] ?? 'border-slate-700' })),
  ]
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${botoes.length}, minmax(0, 1fr))` }}>
      {botoes.map((b) => (
        <button
          key={b.chave}
          disabled={ocupado}
          onClick={() => ('status' in b.gesto && b.gesto.status === 'aprovada' ? setPerguntar(true) : fazer(b.gesto))}
          className={`rounded-xl border py-2.5 text-sm ${b.cor}`}
        >
          {b.rotulo}
        </button>
      ))}
      {perguntar && (
        <PerguntaGanho
          titulo={vaga.traducao?.titulo ?? vaga.titulo}
          confirmar={(valor) => {
            setPerguntar(false)
            fazer({ status: 'aprovada', valor })
          }}
          cancelar={() => setPerguntar(false)}
        />
      )}
    </div>
  )
}

const NOME_IDIOMA: Record<string, string> = { es: 'espanhol', en: 'inglês', fr: 'francês', it: 'italiano', de: 'alemão' }

export type EstadoTraducao = ReturnType<typeof useTraducao>

/** Tradução da vaga: a que o Claude já gravou ou a que o botão Traduzir busca na hora. */
export function useTraducao(vaga: Vaga) {
  const qc = useQueryClient()
  const [traducao, setTraducao] = useState<Traducao | null>(vaga.traducao)
  const [original, setOriginal] = useState(false)
  useEffect(() => {
    setTraducao(vaga.traducao)
    setOriginal(false)
  }, [vaga.id, vaga.traducao])
  const traduzir = useMutation({
    mutationFn: () => api.traduzir(vaga),
    onSuccess: (r) => {
      setTraducao(r.traducao)
      setOriginal(false)
      qc.invalidateQueries({ queryKey: ['vagas'] })
      qc.invalidateQueries({ queryKey: ['vaga', vaga.id] })
    },
  })
  const estrangeira = !traducao && detectarIdioma(`${vaga.titulo}\n${vaga.descricao ?? ''}`) !== 'pt'
  return {
    traducao,
    original,
    setOriginal,
    estrangeira,
    traduzir: () => traduzir.mutate(),
    traduzindo: traduzir.isPending,
    erro: traduzir.error ? (traduzir.error as Error).message : null,
    titulo: traducao && !original ? traducao.titulo : vaga.titulo,
  }
}

/** Descrição com o botão Traduzir; depois de traduzida, alterna entre português e original. */
export function DescricaoVaga({ vaga, t }: { vaga: Vaga; t: EstadoTraducao }) {
  const tr = t.traducao
  return (
    <div className="mt-4">
      {tr && (
        <div className="mb-2 inline-flex rounded-full border border-slate-700 p-0.5 text-xs">
          <button
            onClick={() => t.setOriginal(false)}
            className={`rounded-full px-3 py-1 ${!t.original ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400'}`}
          >
            Português
          </button>
          <button
            onClick={() => t.setOriginal(true)}
            className={`rounded-full px-3 py-1 ${t.original ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400'}`}
          >
            Original{tr.idiomaOriginal && NOME_IDIOMA[tr.idiomaOriginal] ? ` (${NOME_IDIOMA[tr.idiomaOriginal]})` : ''}
          </button>
        </div>
      )}
      {!tr && t.estrangeira && (
        <button
          onClick={t.traduzir}
          disabled={t.traduzindo}
          className="mb-2 rounded-full border border-sky-500/40 px-3 py-1 text-xs text-sky-300 disabled:opacity-60"
        >
          {t.traduzindo ? 'Traduzindo…' : 'Traduzir para o português'}
        </button>
      )}
      {t.erro && <p className="mb-2 text-xs text-rose-300">{t.erro}</p>}
      <p className="whitespace-pre-wrap leading-relaxed text-slate-200">
        {tr && !t.original ? tr.descricao : vaga.descricao || 'Sem descrição na lista. Veja na Workana.'}
      </p>
      {!vaga.descricaoCompleta && <PedirCompleta vaga={vaga} />}
    </div>
  )
}

/** A lista da Workana só traz o começo; a extensão abre a página da vaga para pegar o resto. */
function PedirCompleta({ vaga }: { vaga: Vaga }) {
  const qc = useQueryClient()
  const pedir = useMutation({
    mutationFn: () => api.pedirDetalhe(vaga.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vagas'] }),
  })
  const pedido = vaga.detalhePedido || pedir.isSuccess
  return (
    <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs text-slate-400">
      {pedido ? (
        <p>Pedido feito. A extensão abre a página da vaga na próxima rodada (até uns 6 minutos) e a descrição completa aparece aqui.</p>
      ) : (
        <div className="flex items-center gap-3">
          <p className="flex-1">Este é só o começo do texto (a lista da Workana corta).</p>
          <button
            onClick={() => pedir.mutate()}
            disabled={pedir.isPending}
            className="shrink-0 rounded-full border border-sky-500/40 px-3 py-1 text-sky-300 disabled:opacity-60"
          >
            {pedir.isPending ? 'Pedindo…' : 'Buscar texto completo'}
          </button>
        </div>
      )}
      {pedir.error && <p className="mt-1 text-rose-300">{(pedir.error as Error).message}</p>}
    </div>
  )
}

function Topicos({ titulo, itens, cor, marca }: { titulo: string; itens: string[]; cor: string; marca: string }) {
  if (itens.length === 0) return null
  return (
    <div className="mt-3">
      <p className={`text-xs font-semibold uppercase tracking-wide ${cor}`}>{titulo}</p>
      <ul className="mt-1 space-y-1">
        {itens.map((t, i) => (
          <li key={i} className="flex gap-2 text-sm leading-snug text-slate-200">
            <span className={`shrink-0 ${cor}`}>{marca}</span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** O que o Claude gravou sobre a vaga, em blocos: resumo, bom, ruim, perguntas, como resolver. */
export function AnaliseClaude({ vaga }: { vaga: Vaga }) {
  const a = vaga.analise!
  const [copiado, setCopiado] = useState(false)
  const extras = [
    a.tipo,
    a.esforcoHoras != null ? `~${a.esforcoHoras} h de trabalho` : null,
  ].filter(Boolean)
  return (
    <div className="mt-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4">
      <div className="flex items-start gap-3">
        <Nota valor={a.nota} grande />
        <div className="flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-sky-400">Análise do Claude</p>
          <p className="mt-0.5 text-sm font-medium text-slate-100">{a.resumo}</p>
          {extras.length > 0 && <p className="mt-1 text-xs text-slate-400">{extras.join(' · ')}</p>}
        </div>
      </div>
      <Topicos titulo="O que é bom" itens={a.pontosBons} cor="text-emerald-400" marca="✓" />
      <Topicos titulo="O que é ruim" itens={[...a.pontosRuins, ...(a.risco && !a.pontosRuins.length ? [a.risco] : [])]} cor="text-rose-400" marca="✗" />
      <Topicos titulo="Perguntar ao cliente" itens={a.perguntas} cor="text-amber-300" marca="?" />
      {a.solucao && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-sky-400">Como resolver</p>
          <p className="mt-1 text-sm leading-snug text-slate-200">{a.solucao}</p>
        </div>
      )}
      {a.obs && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Obs.</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-snug text-slate-300">{a.obs}</p>
        </div>
      )}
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

const reais = (n: number) => `R$ ${n.toLocaleString('pt-BR')}`

/** Orçamento do cliente convertido para reais (o texto original fica no título do selo). */
export function OrcamentoReais({ vaga }: { vaga: Vaga }) {
  const { data: filtros } = useQuery({ queryKey: ['filtros'], queryFn: api.filtros })
  if (!vaga.orcamentoTexto) return null
  const f = faixaEmReais(vaga, filtros?.cotacaoDolar ?? 5.5)
  const texto =
    f.min != null && f.max != null && f.min !== f.max ? `${reais(f.min)} – ${reais(f.max)}` : f.min != null || f.max != null ? reais((f.min ?? f.max)!) : null
  return (
    <span title={vaga.orcamentoTexto}>
      <Etiqueta cor="verde">{texto ? `${vaga.porHora ? '' : vaga.orcamentoMin == null ? 'até ' : ''}${texto}${vaga.porHora ? '/h' : ''}` : vaga.orcamentoTexto}</Etiqueta>
    </span>
  )
}

/** Só para você: quanto cobrar e quantas horas isso paga. Nada disso vai no texto da proposta. */
export function QuadroPreco({ vaga }: { vaga: Vaga }) {
  const { data: filtros } = useQuery({ queryKey: ['filtros'], queryFn: api.filtros })
  if (!filtros) return null
  const p = sugerirPreco(vaga, filtros)
  const esforco = vaga.analise?.esforcoHoras ?? null
  return (
    <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-400">Seu preço · não vai na proposta</p>
      {!p ? (
        <p className="mt-1 text-sm text-slate-300">O cliente não informou orçamento. Sua hora: {reais(filtros.valorHora)}.</p>
      ) : p.porHora ? (
        <p className="mt-1 text-sm text-slate-200">
          Cobrar <b className="text-lg text-emerald-300">{reais(p.preco)}/h</b> (mínimo do cliente; sua base é {reais(filtros.valorHora)}/h)
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-200">
            Cobrar <b className="text-lg text-emerald-300">{reais(p.preco)}</b> (mínimo do cliente) · você recebe <b>{reais(p.recebe)}</b> (Workana fica com 20%) · cabem <b>{p.horas} h</b> a {reais(filtros.valorHora)}/h
          </p>
          {esforco != null && (
            <p className={`mt-1 text-xs ${esforco > p.horas! ? 'text-amber-300' : 'text-emerald-300'}`}>
              {esforco > p.horas!
                ? `O Claude estima ~${esforco} h para tudo: proponha uma 1ª versão de ${p.horas} h e o resto como fase 2 (ou cobre ${reais(precoBonito(Math.ceil((esforco * filtros.valorHora) / 0.8 / 50) * 50))}).`
                : `O Claude estima ~${esforco} h: cabe no preço.`}
            </p>
          )}
        </>
      )}
    </div>
  )
}

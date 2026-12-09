import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { detectarIdioma } from '../../lib/idioma'
import { traduzirSemChave } from '../../lib/tradutores'
import { domToPng } from 'modern-screenshot'
import { api } from '../api'
import { copiar } from '../copiar'
import type { Mockup, Proposta, Vaga } from '../../lib/tipos'
import { Cartao } from './ui'
import { textoProximaRodada } from '../../lib/rodada'

const TAMANHO = { desktop: { w: 1280, h: 800 }, celular: { w: 390, h: 844 } } as const
const reais = (n: number) => `R$ ${n.toLocaleString('pt-BR')}`

const nomeArquivo = (vaga: Vaga, i: number, m: Mockup) =>
  `${vaga.slug.slice(0, 40)}-${i + 1}-${m.titulo}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png'

const NOME_IDIOMA: Record<string, string> = { en: 'inglês', es: 'espanhol' }
const CAIXA = 'mt-3 whitespace-pre-wrap rounded-xl bg-slate-950/60 p-3 text-[15px] leading-relaxed text-slate-100'

/**
 * Texto da proposta. Em outro idioma, mostra primeiro em português (para ler) e a versão que vai
 * ser enviada numa segunda aba; o botão Copiar sempre copia a versão para enviar.
 */
function TextoProposta({ proposta }: { proposta: Proposta }) {
  const idioma = detectarIdioma(proposta.texto)
  const [verEnviar, setVerEnviar] = useState(false)
  // Propostas antigas sem a versão em português: traduz no navegador só para ler.
  const traducao = useQuery({
    queryKey: ['proposta-pt', proposta.texto],
    queryFn: async () => (await traduzirSemChave(proposta.texto, '', idioma)).titulo,
    enabled: idioma !== 'pt' && !proposta.textoPt,
    staleTime: Infinity,
    retry: 1,
  })
  if (idioma === 'pt') return <p className={CAIXA}>{proposta.texto}</p>
  const pt = proposta.textoPt ?? traducao.data
  const aba = (ativa: boolean) => `flex-1 rounded-full py-2 text-sm ${ativa ? 'bg-slate-100 font-medium text-slate-950' : 'text-slate-300'}`
  return (
    <>
      <div className="mt-3 flex gap-1 rounded-full bg-slate-900 p-1">
        <button onClick={() => setVerEnviar(false)} className={aba(!verEnviar)}>Em português</button>
        <button onClick={() => setVerEnviar(true)} className={aba(verEnviar)}>Para enviar ({NOME_IDIOMA[idioma]})</button>
      </div>
      {verEnviar ? (
        <p className={CAIXA}>{proposta.texto}</p>
      ) : pt ? (
        <>
          <p className={CAIXA}>{pt}</p>
          <p className="mt-1.5 text-xs text-slate-500">Só para você ler. O que vai para o cliente está em "Para enviar".</p>
        </>
      ) : (
        <p className={`${CAIXA} text-slate-400`}>{traducao.isError ? 'Não deu para traduzir agora. Veja em "Para enviar".' : 'Traduzindo…'}</p>
      )}
    </>
  )
}

/** Proposta + mockups que o Claude deixou prontos: copiar o texto e salvar as imagens. */
export function PropostaPronta({ vaga, proposta, cabecalho }: { vaga: Vaga; proposta: Proposta | null; cabecalho?: ReactNode }) {
  const [copiado, setCopiado] = useState(false)
  const [imagens, setImagens] = useState<Record<number, File>>({})
  if (!proposta) {
    if (vaga.status !== 'interessa') return null
    return (
      <Cartao className="mt-5">
        <h3 className="text-sm font-medium text-slate-300">Proposta e mockup</h3>
        <p className="mt-1 text-sm text-slate-400">O Claude prepara na próxima rodada, {textoProximaRodada()}, e avisa no celular.</p>
      </Cartao>
    )
  }

  async function copiarTexto() {
    await copiar(proposta!.texto)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  return (
    <section className="mt-5 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4">
      {cabecalho}
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-300">Proposta pronta</h3>
        <span className="text-xs text-slate-500">{new Date(proposta.criadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
      </div>
      {proposta.refazer && <p className="mt-1 text-xs text-amber-300">Você pediu outra versão: o Claude refaz na próxima rodada, {textoProximaRodada()}.</p>}

      <Valores proposta={proposta} />
      {proposta.observacao && <p className="mt-2 text-sm text-slate-400">{proposta.observacao}</p>}

      <TextoProposta proposta={proposta} />
      <button
        onClick={copiarTexto}
        className={`mt-3 w-full rounded-2xl py-3.5 text-base font-semibold ${copiado ? 'bg-sky-200 text-slate-950' : 'bg-sky-400 text-slate-950 active:bg-sky-300'}`}
      >
        {copiado ? 'Copiado! Cole na Workana' : `Copiar proposta${NOME_IDIOMA[detectarIdioma(proposta.texto)] ? ` (em ${NOME_IDIOMA[detectarIdioma(proposta.texto)]})` : ''}`}
      </button>

      <h4 className="mt-5 text-sm font-medium text-slate-300">
        {proposta.mockups.length === 1 ? 'Mockup' : `Mockups (${proposta.mockups.length})`} · toque para abrir
      </h4>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {proposta.mockups.map((m, i) => (
          <TelaMockup key={i} mockup={m} arquivo={nomeArquivo(vaga, i, m)} pronto={(f) => setImagens((x) => ({ ...x, [i]: f }))} />
        ))}
      </div>
      {proposta.mockups.length > 1 && <SalvarTodas arquivos={proposta.mockups.map((_, i) => imagens[i]).filter((f): f is File => !!f)} total={proposta.mockups.length} />}

      <OutraVersao vagaId={vaga.id} />
    </section>
  )
}

/** Uma imagem por vez: no celular, gerar várias juntas trava a tela. */
let fila: Promise<unknown> = Promise.resolve()
function naFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const r = fila.then(tarefa, tarefa)
  fila = r.catch(() => undefined)
  return r
}

/**
 * Mostra o mockup e já deixa o PNG pronto em segundo plano. Assim, no toque, o celular abre o
 * "compartilhar/salvar" na hora (o iPhone só deixa compartilhar logo depois do toque) e dá para
 * segurar o dedo na imagem para "Salvar em Fotos".
 */
function TelaMockup({ mockup, arquivo, pronto }: { mockup: Mockup; arquivo: string; pronto: (f: File) => void }) {
  const { w, h } = TAMANHO[mockup.formato] ?? TAMANHO.desktop
  const caixa = useRef<HTMLDivElement>(null)
  const quadro = useRef<HTMLIFrameElement>(null)
  const [escala, setEscala] = useState(0.25)
  const [png, setPng] = useState<{ url: string; arquivo: File } | null>(null)
  const [estado, setEstado] = useState<'' | 'ok' | 'erro'>('')
  const [aberta, setAberta] = useState(false)

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => setEscala(Math.min(el.clientWidth / w, el.clientHeight / h))
    medir()
    const obs = new ResizeObserver(medir)
    obs.observe(el)
    return () => obs.disconnect()
  }, [w])

  useEffect(() => () => { if (png) URL.revokeObjectURL(png.url) }, [png])

  async function gerar() {
    const doc = quadro.current?.contentDocument
    if (!doc || png) return
    try {
      const blob = await naFila(async () => {
        const url = await domToPng(doc.documentElement, { width: w, height: h, scale: 2, backgroundColor: '#ffffff' })
        return (await fetch(url)).blob()
      })
      const f = new File([blob], arquivo, { type: 'image/png' })
      setPng({ url: URL.createObjectURL(blob), arquivo: f })
      pronto(f)
    } catch (e) {
      console.error(e)
      setEstado('erro')
    }
  }

  function salvar() {
    if (!png) return
    const toque = matchMedia('(pointer: coarse)').matches
    if (toque && navigator.canShare?.({ files: [png.arquivo] })) {
      navigator.share({ files: [png.arquivo] }).then(() => setEstado('ok'), () => undefined)
      return
    }
    const a = document.createElement('a')
    a.href = png.url
    a.download = arquivo
    document.body.appendChild(a)
    a.click()
    a.remove()
    setEstado('ok')
  }

  return (
    <>
      <button onClick={() => setAberta(true)} className="block text-left">
        <div ref={caixa} className="relative grid h-28 place-items-center overflow-hidden rounded-lg border border-slate-700 bg-slate-900 active:opacity-80">
          {png ? (
            <img src={png.url} alt={mockup.titulo} className="max-h-full max-w-full object-contain" />
          ) : (
            <div style={{ width: w * escala, height: h * escala }} className="overflow-hidden bg-white">
              <iframe
                ref={quadro}
                title={mockup.titulo}
                sandbox="allow-same-origin"
                srcDoc={mockup.html}
                onLoad={gerar}
                style={{ width: w, height: h, transform: `scale(${escala})`, transformOrigin: '0 0', border: 0, pointerEvents: 'none' }}
              />
            </div>
          )}
          {estado === 'ok' && <span className="absolute right-1 top-1 rounded-full bg-emerald-500 px-1.5 text-xs text-slate-950">✓</span>}
        </div>
        <p className="mt-1 truncate text-xs text-slate-400">{mockup.titulo}</p>
      </button>

      {aberta && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur" onClick={() => setAberta(false)}>
          <div className="flex items-center gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
            <p className="flex-1 truncate font-medium">{mockup.titulo}</p>
            <button onClick={() => setAberta(false)} aria-label="Fechar" className="grid size-10 place-items-center rounded-full bg-slate-800 text-2xl font-light">
              ×
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-auto p-3">
            {png ? (
              <img src={png.url} alt={mockup.titulo} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full rounded-lg object-contain" />
            ) : (
              <p className="text-slate-400">{estado === 'erro' ? 'Não deu para gerar a imagem.' : 'Preparando a imagem…'}</p>
            )}
          </div>
          <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={salvar}
              disabled={!png}
              className="w-full rounded-2xl bg-sky-400 py-3.5 text-base font-semibold text-slate-950 active:bg-sky-300 disabled:opacity-50"
            >
              {estado === 'ok' ? 'Salva ✓' : 'Salvar imagem'}
            </button>
            {png && <p className="mt-2 text-center text-xs text-slate-500">No iPhone também dá para segurar o dedo na imagem e tocar em "Salvar em Fotos".</p>}
          </div>
        </div>
      )}
    </>
  )
}

/** Valor, valor da hora, horas e prazo logo no começo, cada um com toque para copiar só o número. */
function Valores({ proposta }: { proposta: Proposta }) {
  const { valorReais: valor, horas, prazoDias: prazo } = proposta
  if (valor == null && horas == null && prazo == null) return null
  const porHora = valor != null && horas ? Math.round(valor / horas) : null
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-xs text-slate-400">Para os campos da Workana (toque para copiar):</p>
      <div className="grid grid-cols-2 gap-2">
        {valor != null && <CampoCopiar rotulo="Valor total" mostrar={reais(valor)} valor={String(valor)} />}
        {porHora != null && <CampoCopiar rotulo="Valor da hora" mostrar={reais(porHora)} valor={String(porHora)} />}
        {horas != null && <CampoCopiar rotulo="Horas" mostrar={`${horas} h`} valor={String(horas)} />}
        {prazo != null && <CampoCopiar rotulo="Prazo" mostrar={`${prazo} ${prazo === 1 ? 'dia' : 'dias'}`} valor={String(prazo)} />}
      </div>
    </div>
  )
}

/** Salva todas as imagens de uma vez: no celular abre o compartilhar com todas (Salvar N imagens); no PC baixa uma por uma. */
function SalvarTodas({ arquivos, total }: { arquivos: File[]; total: number }) {
  const [feito, setFeito] = useState(false)
  const prontas = arquivos.length === total
  async function salvar() {
    const toque = matchMedia('(pointer: coarse)').matches
    if (toque && navigator.canShare?.({ files: arquivos })) {
      navigator.share({ files: arquivos }).then(() => setFeito(true), () => undefined)
      return
    }
    for (const f of arquivos) {
      const url = URL.createObjectURL(f)
      const a = document.createElement('a')
      a.href = url
      a.download = f.name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
      await new Promise((r) => setTimeout(r, 400))
    }
    setFeito(true)
  }
  return (
    <button
      onClick={salvar}
      disabled={!prontas}
      className="mt-4 w-full rounded-2xl border border-sky-500/40 bg-sky-500/10 py-3.5 text-base font-semibold text-sky-200 active:bg-sky-500/20 disabled:opacity-50"
    >
      {!prontas ? `Preparando imagens… ${arquivos.length}/${total}` : feito ? `${total} imagens salvas ✓` : `Baixar todas as imagens (${total})`}
    </button>
  )
}

function OutraVersao({ vagaId }: { vagaId: number }) {
  const cliente = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const [pedido, setPedido] = useState('')
  const pedir = useMutation({
    mutationFn: () => api.outraVersao(vagaId, pedido),
    onSuccess: () => {
      setAberto(false)
      setPedido('')
      cliente.invalidateQueries({ queryKey: ['vaga', vagaId] })
      cliente.invalidateQueries({ queryKey: ['propostas'] })
      cliente.invalidateQueries({ queryKey: ['grupos'] })
    },
  })
  if (!aberto) {
    return (
      <button onClick={() => setAberto(true)} className="mt-4 text-sm text-slate-400 underline">
        Pedir outra versão
      </button>
    )
  }
  return (
    <div className="mt-4">
      <textarea
        value={pedido}
        onChange={(e) => setPedido(e.target.value)}
        rows={3}
        placeholder="O que mudar? Ex.: mais curta, citar o automatizador, mockup do celular"
        className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm"
      />
      <div className="mt-2 flex gap-2">
        <button onClick={() => pedir.mutate()} disabled={pedir.isPending} className="flex-1 rounded-xl bg-slate-700 py-2.5 text-sm font-medium">
          {pedir.isPending ? 'Enviando…' : 'Refazer na próxima rodada'}
        </button>
        <button onClick={() => setAberto(false)} className="rounded-xl px-4 py-2.5 text-sm text-slate-400">
          Cancelar
        </button>
      </div>
    </div>
  )
}

/** Botão que copia só o número (para colar direto no campo da Workana). */
function CampoCopiar({ rotulo, mostrar, valor }: { rotulo: string; mostrar: string; valor: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button
      onClick={async () => {
        await copiar(valor)
        setOk(true)
        setTimeout(() => setOk(false), 2000)
      }}
      className={`rounded-xl border px-2 py-2.5 text-center ${ok ? 'border-emerald-400 bg-emerald-400/15' : 'border-slate-700 bg-slate-900 active:bg-slate-800'}`}
    >
      <span className="block text-[11px] uppercase tracking-wide text-slate-400">{ok ? 'Copiado!' : rotulo}</span>
      <span className="block text-base font-semibold text-emerald-300">{mostrar}</span>
    </button>
  )
}

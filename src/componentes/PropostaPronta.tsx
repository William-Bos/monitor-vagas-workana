import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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

/** Proposta + mockups que o Claude deixou prontos: copiar o texto e salvar as imagens. */
export function PropostaPronta({ vaga, proposta, cabecalho }: { vaga: Vaga; proposta: Proposta | null; cabecalho?: ReactNode }) {
  const [copiado, setCopiado] = useState(false)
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

      <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-950/60 p-3 text-[15px] leading-relaxed text-slate-100">{proposta.texto}</p>
      <button
        onClick={copiarTexto}
        className={`mt-3 w-full rounded-2xl py-3.5 text-base font-semibold ${copiado ? 'bg-sky-200 text-slate-950' : 'bg-sky-400 text-slate-950 active:bg-sky-300'}`}
      >
        {copiado ? 'Copiado! Cole na Workana' : 'Copiar proposta'}
      </button>

      {(proposta.valorReais != null || proposta.prazoDias != null || proposta.horas != null) && (
        <div className="mt-4">
          <p className="mb-1.5 text-xs text-slate-400">Para os campos da Workana (toque para copiar):</p>
          <div className="grid grid-cols-3 gap-2">
            {proposta.valorReais != null && <CampoCopiar rotulo="Valor" mostrar={reais(proposta.valorReais)} valor={String(proposta.valorReais)} />}
            {proposta.horas != null && <CampoCopiar rotulo="Horas" mostrar={`${proposta.horas} h`} valor={String(proposta.horas)} />}
            {proposta.prazoDias != null && <CampoCopiar rotulo="Prazo" mostrar={`${proposta.prazoDias} ${proposta.prazoDias === 1 ? 'dia' : 'dias'}`} valor={String(proposta.prazoDias)} />}
          </div>
        </div>
      )}
      {proposta.observacao && <p className="mt-2 text-sm text-slate-400">{proposta.observacao}</p>}

      <h4 className="mt-5 text-sm font-medium text-slate-300">
        {proposta.mockups.length === 1 ? 'Mockup' : `Mockups (${proposta.mockups.length})`} · salve e anexe na proposta
      </h4>
      <div className="mt-2 space-y-4">
        {proposta.mockups.map((m, i) => (
          <TelaMockup key={i} mockup={m} arquivo={nomeArquivo(vaga, i, m)} />
        ))}
      </div>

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
function TelaMockup({ mockup, arquivo }: { mockup: Mockup; arquivo: string }) {
  const { w, h } = TAMANHO[mockup.formato] ?? TAMANHO.desktop
  const caixa = useRef<HTMLDivElement>(null)
  const quadro = useRef<HTMLIFrameElement>(null)
  const [escala, setEscala] = useState(0.25)
  const [png, setPng] = useState<{ url: string; arquivo: File } | null>(null)
  const [estado, setEstado] = useState<'' | 'ok' | 'erro'>('')

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => setEscala(Math.min(1, el.clientWidth / w))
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
      setPng({ url: URL.createObjectURL(blob), arquivo: new File([blob], arquivo, { type: 'image/png' }) })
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
    <div>
      <div ref={caixa} className={mockup.formato === 'celular' ? 'mx-auto w-full max-w-[260px]' : 'w-full'}>
        <div className="relative overflow-hidden rounded-lg border border-slate-700 bg-white" style={{ height: h * escala }}>
          {png ? (
            <img src={png.url} alt={mockup.titulo} className="block h-full w-full" />
          ) : (
            <iframe
              ref={quadro}
              title={mockup.titulo}
              sandbox="allow-same-origin"
              srcDoc={mockup.html}
              onLoad={gerar}
              style={{ width: w, height: h, transform: `scale(${escala})`, transformOrigin: '0 0', border: 0, pointerEvents: 'none' }}
            />
          )}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="flex-1 truncate text-sm text-slate-400">{mockup.titulo}</span>
        <button
          onClick={salvar}
          disabled={!png}
          className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-medium active:bg-slate-700 disabled:opacity-50"
        >
          {estado === 'erro' ? 'Não deu para gerar' : !png ? 'Preparando…' : estado === 'ok' ? 'Salva ✓' : 'Salvar imagem'}
        </button>
      </div>
      {png && <p className="mt-1 text-xs text-slate-500">No iPhone também dá para segurar o dedo na imagem e tocar em "Salvar em Fotos".</p>}
    </div>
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

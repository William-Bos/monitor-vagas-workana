import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { copiar } from '../copiar'
import { linkExterno } from '../externo'
import { linkClaude } from '../../lib/prompt'
import { haQuantoTempo } from '../../lib/texto'
import {
  CIDADES_SUGERIDAS, NOME_STATUS_EMPRESA, RAMOS_SUGERIDOS, STATUS_EMPRESA, linkWhatsApp, pedidoProspeccao,
  type BuscaProspeccao, type EmpresaProspeccao, type StatusEmpresa,
} from '../../lib/tipos-prospeccao'
import { Carregando, Cartao, Etiqueta, Topo } from '../componentes/ui'

type Filtro = 'nova' | 'andamento' | 'todas'
const EM_ANDAMENTO: StatusEmpresa[] = ['enviada', 'respondeu', 'reuniao', 'fechou']

const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

export default function Clientes() {
  const { data, isLoading, error } = useQuery({ queryKey: ['prospeccao'], queryFn: api.prospeccao, refetchInterval: 30_000 })
  const [filtro, setFiltro] = useState<Filtro>('nova')
  const buscas = data?.buscas ?? []
  const todas = buscas.flatMap((b) => b.empresas)
  const contagem = {
    nova: todas.filter((e) => e.status === 'nova').length,
    andamento: todas.filter((e) => EM_ANDAMENTO.includes(e.status)).length,
    todas: todas.length,
  }
  const passa = (e: EmpresaProspeccao) =>
    filtro === 'todas' ? true : filtro === 'nova' ? e.status === 'nova' : EM_ANDAMENTO.includes(e.status)

  return (
    <>
      <Topo titulo="Clientes locais" />
      <NovaBusca />
      {isLoading && <Carregando />}
      {error && <p className="py-6 text-center text-sm text-rose-300">{(error as Error).message}</p>}
      {todas.length > 0 && (
        <div className="mb-4 mt-6 flex gap-2">
          {(
            [
              ['nova', 'A enviar'],
              ['andamento', 'Em conversa'],
              ['todas', 'Todas'],
            ] as [Filtro, string][]
          ).map(([f, nome]) => (
            <button
              key={f}
              onClick={() => setFiltro(f)}
              className={`rounded-full px-3 py-1.5 text-sm ${filtro === f ? 'bg-white/10 text-white' : 'text-slate-400'}`}
            >
              {nome} <span className="text-slate-500">{contagem[f]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mt-4 space-y-6">
        {buscas.map((b) => (
          <Busca key={b.id} busca={b} empresas={b.empresas.filter(passa)} filtrando={filtro !== 'todas'} />
        ))}
      </div>
      {data && buscas.length === 0 && (
        <p className="py-10 text-center text-sm text-slate-500">
          Escolha a cidade e o tipo de negócio acima. O Claude procura no Google Maps só as empresas com telefone e traz a mensagem e a proposta de cada uma.
        </p>
      )}
    </>
  )
}

function NovaBusca() {
  const cliente = useQueryClient()
  const [cidade, setCidade] = useState('')
  const [ramo, setRamo] = useState('')
  const [quantidade, setQuantidade] = useState(10)
  const [observacao, setObservacao] = useState('')
  const [pedido, setPedido] = useState<string | null>(null)
  const criar = useMutation({
    mutationFn: () => api.novaBusca({ cidade, ramo, quantidade, observacao: observacao || undefined }),
    onSuccess: (r) => {
      setPedido(r.pedido)
      cliente.invalidateQueries({ queryKey: ['prospeccao'] })
    },
  })

  if (pedido) return <PedidoPronto pedido={pedido} fechar={() => { setPedido(null); setRamo(''); setObservacao('') }} />

  return (
    <Cartao>
      <p className="text-sm font-medium">Onde procurar clientes?</p>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          criar.mutate()
        }}
      >
        <input
          value={cidade}
          onChange={(e) => setCidade(e.target.value)}
          list="cidades"
          placeholder="Cidade ou bairro (ex.: Canoas)"
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm outline-none focus:border-sky-400"
        />
        <datalist id="cidades">
          {CIDADES_SUGERIDAS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <input
          value={ramo}
          onChange={(e) => setRamo(e.target.value)}
          placeholder="Tipo de negócio (ex.: barbearia)"
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm outline-none focus:border-sky-400"
        />
        <div className="flex flex-wrap gap-1.5">
          {RAMOS_SUGERIDOS.map((r) => (
            <button
              type="button"
              key={r}
              onClick={() => setRamo(r)}
              className={`rounded-full px-2.5 py-1 text-xs ${ramo === r ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          Quantas
          {[5, 10, 15, 20].map((q) => (
            <button
              type="button"
              key={q}
              onClick={() => setQuantidade(q)}
              className={`rounded-full px-3 py-1 ${quantidade === q ? 'bg-white/10 text-white' : 'text-slate-400'}`}
            >
              {q}
            </button>
          ))}
        </div>
        <textarea
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          rows={2}
          placeholder="Observação para o Claude (opcional): ex.: só bairros longe do centro"
          className="w-full resize-none rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-400"
        />
        {criar.error && <p className="text-sm text-rose-300">{(criar.error as Error).message}</p>}
        <button
          disabled={!cidade.trim() || !ramo.trim() || criar.isPending}
          className="w-full rounded-xl bg-sky-400 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"
        >
          {criar.isPending ? 'Criando…' : 'Procurar oportunidades'}
        </button>
      </form>
    </Cartao>
  )
}

/** Depois de criar a busca: o pedido vai para o Claude do computador (ele usa o Chrome para abrir o Google Maps). */
function PedidoPronto({ pedido, fechar }: { pedido: string; fechar?: () => void }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <Cartao className="border-sky-500/30 bg-sky-500/5">
      <p className="text-sm text-slate-200">
        Abra no Claude do <b>computador</b>, com o Chrome ligado: ele procura no Google Maps e grava aqui as empresas com a mensagem e a proposta.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a
          {...linkExterno(linkClaude(pedido))}
          className="rounded-xl bg-sky-400 py-2.5 text-center text-sm font-semibold text-slate-950"
        >
          Abrir no Claude
        </a>
        <button
          onClick={async () => {
            await copiar(pedido)
            setCopiado(true)
          }}
          className="rounded-xl bg-slate-800 py-2.5 text-sm"
        >
          {copiado ? 'Copiado!' : 'Copiar pedido'}
        </button>
      </div>
      {fechar && (
        <button onClick={fechar} className="mt-2 w-full py-2 text-xs text-slate-400">
          Fazer outra busca
        </button>
      )}
    </Cartao>
  )
}

function Busca({ busca, empresas, filtrando }: { busca: BuscaProspeccao; empresas: EmpresaProspeccao[]; filtrando: boolean }) {
  const cliente = useQueryClient()
  const pendente = busca.concluidaEm == null
  const pedido = useMemo(() => pedidoProspeccao(busca), [busca])
  if (filtrando && !pendente && empresas.length === 0) return null
  return (
    <section>
      <header className="mb-2 flex items-baseline gap-2">
        <h2 className="flex-1 text-base font-semibold first-letter:uppercase">
          {busca.ramo} em {busca.cidade}
        </h2>
        <span className="text-xs text-slate-500">
          {dia(busca.criadaEm)} · {busca.empresas.length}/{busca.quantidade}
        </span>
        <button
          onClick={async () => {
            if (!confirm(`Apagar a busca "${busca.ramo} em ${busca.cidade}" e as empresas dela?`)) return
            await api.apagarBusca(busca.id)
            cliente.invalidateQueries({ queryKey: ['prospeccao'] })
          }}
          className="text-xs text-slate-500"
          aria-label="Apagar busca"
        >
          Apagar
        </button>
      </header>
      {busca.resumo && <p className="mb-3 text-sm text-slate-400">{busca.resumo}</p>}
      {pendente && (
        <div className="mb-3">
          <p className="mb-2 text-xs text-amber-300">
            {busca.empresas.length ? `O Claude já gravou ${busca.empresas.length}; ainda não terminou.` : 'Esperando o Claude procurar.'}
          </p>
          <PedidoPronto pedido={pedido} />
        </div>
      )}
      <div className="space-y-3">
        {empresas.map((e) => (
          <Empresa key={e.id} e={e} />
        ))}
      </div>
    </section>
  )
}

function Prioridade({ valor }: { valor: number }) {
  if (valor <= 2) return <Etiqueta cor="verde">{valor === 1 ? 'Ótima chance' : 'Boa chance'}</Etiqueta>
  if (valor === 3) return <Etiqueta cor="ambar">Média</Etiqueta>
  return <Etiqueta>Fraca</Etiqueta>
}

function Empresa({ e }: { e: EmpresaProspeccao }) {
  const cliente = useQueryClient()
  const [aberto, setAberto] = useState<'mensagem' | 'proposta' | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  const [perguntarEnvio, setPerguntarEnvio] = useState(false)
  const mudar = useMutation({
    mutationFn: (s: StatusEmpresa) => api.statusEmpresa(e.id, s),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['prospeccao'] }),
  })
  const copiarTexto = async (qual: 'mensagem' | 'proposta') => {
    await copiar(e[qual])
    setCopiado(qual)
  }
  const semSite = !e.site || /instagram|facebook|linktr|lkt\.bio|bio\.link|g\.co|business\.site/i.test(e.site)

  return (
    <Cartao className={e.status === 'descartada' ? 'opacity-50' : ''}>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <p className="font-medium leading-snug">{e.nome}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {e.nota != null && `${e.nota.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} ★ (${e.avaliacoes ?? 0})`}
            {e.bairro && ` · ${e.bairro}`}
            {e.ramo && ` · ${e.ramo}`}
          </p>
        </div>
        <Prioridade valor={e.prioridade} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Etiqueta cor={e.celular ? 'verde' : 'cinza'}>
          {e.celular ? 'Celular' : 'Fixo'} {e.telefone}
        </Etiqueta>
        <Etiqueta cor={semSite ? 'ambar' : 'cinza'}>{semSite ? (e.site ? `Só ${e.site}` : 'Sem site') : 'Tem site'}</Etiqueta>
        {e.status !== 'nova' && <Etiqueta cor="azul">{NOME_STATUS_EMPRESA[e.status]}</Etiqueta>}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-300">{e.diagnostico}</p>
      <p className="mt-2 text-sm text-emerald-300">→ {e.solucao}</p>

      <div className="mt-3 flex gap-2">
        {(['mensagem', 'proposta'] as const).map((q) => (
          <button
            key={q}
            onClick={() => setAberto(aberto === q ? null : q)}
            className={`flex-1 rounded-xl py-2 text-xs ${aberto === q ? 'bg-white/10 text-white' : 'bg-slate-800 text-slate-300'}`}
          >
            {q === 'mensagem' ? 'Mensagem' : 'Proposta'}
          </button>
        ))}
      </div>
      {aberto && (
        <div className="mt-2 rounded-xl bg-slate-950/60 p-3">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{e[aberto]}</p>
          <button onClick={() => copiarTexto(aberto)} className="mt-2 text-xs text-sky-300">
            {copiado === aberto ? 'Copiado!' : `Copiar ${aberto}`}
          </button>
          {aberto === 'proposta' && (
            <p className="mt-1 text-[11px] text-slate-500">Mande a proposta só depois que responderem à mensagem.</p>
          )}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        {e.celular ? (
          <a
            {...linkExterno(linkWhatsApp(e.telefoneDigitos, e.mensagem))}
            onClick={(ev) => {
              ev.preventDefault()
              window.open(linkWhatsApp(e.telefoneDigitos, e.mensagem), '_blank', 'noopener')
              if (e.status === 'nova') setPerguntarEnvio(true)
            }}
            className="rounded-xl bg-emerald-500 py-2.5 text-center text-sm font-semibold text-slate-950"
          >
            WhatsApp
          </a>
        ) : (
          <a href={`tel:+55${e.telefoneDigitos}`} className="rounded-xl bg-emerald-500 py-2.5 text-center text-sm font-semibold text-slate-950">
            Ligar
          </a>
        )}
        {e.linkMaps ? (
          <a {...linkExterno(e.linkMaps)} className="rounded-xl bg-slate-800 py-2.5 text-center text-sm">
            Ver no Maps
          </a>
        ) : (
          <span />
        )}
      </div>

      {perguntarEnvio && (
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-500/10 p-2 text-sm">
          <span className="flex-1 text-slate-200">Enviou a mensagem?</span>
          <button
            onClick={() => {
              mudar.mutate('enviada')
              setPerguntarEnvio(false)
            }}
            className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950"
          >
            Sim
          </button>
          <button onClick={() => setPerguntarEnvio(false)} className="px-2 py-1 text-xs text-slate-400">
            Não
          </button>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <label className="text-xs text-slate-500" htmlFor={`st-${e.id}`}>
          Etapa
        </label>
        <select
          id={`st-${e.id}`}
          value={e.status}
          onChange={(ev) => mudar.mutate(ev.target.value as StatusEmpresa)}
          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm"
        >
          {STATUS_EMPRESA.map((s) => (
            <option key={s} value={s}>
              {NOME_STATUS_EMPRESA[s]}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-slate-500">{haQuantoTempo(e.mudouEm)}</span>
      </div>
    </Cartao>
  )
}

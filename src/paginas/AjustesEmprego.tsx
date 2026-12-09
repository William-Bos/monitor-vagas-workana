import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { copiar } from '../copiar'
import { haQuantoTempo } from '../../lib/texto'
import { NOME_CONTRATO, type BuscaLinkedin, type Contrato, type FiltrosEmprego, type Modalidade } from '../../lib/tipos-emprego'
import { Carregando, Cartao } from '../componentes/ui'

const paraLista = (t: string) => t.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)
const CONTRATOS: Contrato[] = ['pj', 'freela', 'pj_ou_clt', 'clt', 'estagio']

/** Uma busca por linha: "termo | local". Só remoto, como o William pediu. */
const buscasParaTexto = (b: BuscaLinkedin[]) => b.map((x) => `${x.termo} | ${x.local}`).join('\n')
function textoParaBuscas(t: string): BuscaLinkedin[] {
  return t
    .split('\n')
    .map((l) => l.split('|').map((s) => s.trim()))
    .filter(([termo]) => termo)
    .map(([termo, local]) => ({ termo, local: local || 'Brasil', modalidades: ['remoto'] as Modalidade[] }))
}

function Gmail() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['chave-gmail'], queryFn: api.chaveGmail })
  const situacao = useQuery({ queryKey: ['empregos', 'nova'], queryFn: () => api.empregos('nova') })
  const nova = useMutation({ mutationFn: api.novaChaveGmail, onSuccess: () => qc.invalidateQueries({ queryKey: ['chave-gmail'] }) })
  const [copiado, setCopiado] = useState('')
  const ultimo = situacao.data?.situacao.gmail.ultimoContato
  const copiarTexto = async (t: string, qual: string) => {
    await copiar(t)
    setCopiado(qual)
    setTimeout(() => setCopiado(''), 2000)
  }
  return (
    <Cartao>
      <h2 className="font-medium">Gmail (envio e respostas)</h2>
      <p className="mt-1 text-sm text-slate-400">
        {ultimo ? `Conectado. Último contato ${haQuantoTempo(ultimo)}.` : 'Ainda não conectado.'} Um script na sua conta do Google manda os currículos e lê as
        respostas a cada 10 minutos. Nada passa por senha: você autoriza no próprio Google.
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-300">
        <li>Abra script.google.com e crie um projeto novo.</li>
        <li>Apague o que estiver lá e cole o código (botão abaixo).</li>
        <li>Em Configurações do projeto → Propriedades do script, crie APP_URL = {location.origin} e CHAVE = a chave abaixo.</li>
        <li>No editor, escolha a função “instalar” e clique em Executar. Aceite as permissões do Gmail.</li>
      </ol>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button disabled={!data} onClick={() => copiarTexto(data!.script, 'script')} className="rounded-xl bg-slate-800 py-2.5 text-sm">
          {copiado === 'script' ? 'Copiado!' : 'Copiar código'}
        </button>
        <button disabled={!data} onClick={() => copiarTexto(data!.chave, 'chave')} className="rounded-xl bg-slate-800 py-2.5 text-sm">
          {copiado === 'chave' ? 'Copiado!' : 'Copiar chave'}
        </button>
        <button disabled={!data} onClick={() => copiarTexto(location.origin, 'url')} className="rounded-xl bg-slate-800 py-2.5 text-sm">
          {copiado === 'url' ? 'Copiado!' : 'Copiar APP_URL'}
        </button>
        <button onClick={() => nova.mutate()} className="rounded-xl bg-slate-800 py-2.5 text-sm text-slate-400">
          Trocar chave
        </button>
      </div>
    </Cartao>
  )
}

export function AjustesEmprego() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['filtros-emprego'], queryFn: api.filtrosEmprego })
  const [f, setF] = useState<FiltrosEmprego | null>(null)
  const [buscas, setBuscas] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (data && !f) {
      setF(data)
      setBuscas(buscasParaTexto(data.buscas))
    }
  }, [data, f])
  const salvar = useMutation({
    mutationFn: (x: FiltrosEmprego) => api.salvarFiltrosEmprego(x),
    onSuccess: (x) => {
      qc.setQueryData(['filtros-emprego'], x)
      qc.invalidateQueries({ queryKey: ['empregos'] })
      setF(x)
      setBuscas(buscasParaTexto(x.buscas))
      setMsg('Salvo.')
    },
    onError: (e) => setMsg((e as Error).message),
  })
  if (!f) return <Carregando />
  const mudar = (parcial: Partial<FiltrosEmprego>) => {
    setMsg('')
    setF({ ...f, ...parcial })
  }
  const campo = 'mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-slate-500'

  return (
    <>
      <h2 id="empregos" className="mb-3 mt-8 text-lg font-semibold text-sky-300">Empregos remotos</h2>
      <div className="space-y-4">
        <Cartao>
          <label className="flex items-center justify-between gap-3">
            <span>
              <span className="font-medium">Ler o LinkedIn</span>
              <span className="block text-sm text-slate-400">A extensão busca uma das pesquisas abaixo a cada rodada, sem login.</span>
            </span>
            <input type="checkbox" checked={f.ativo} onChange={(e) => mudar({ ativo: e.target.checked })} className="size-5 accent-emerald-500" />
          </label>
        </Cartao>

        <Cartao>
          <h2 className="font-medium">Seu currículo</h2>
          <p className="mt-1 text-sm text-slate-400">
            Base que o Claude adapta para cada vaga (em Markdown: # Nome, ## Seções, - itens). Ele só usa o que estiver aqui, então coloque tudo que é verdade.
          </p>
          <label className="mt-3 block text-sm text-slate-400">
            Nome (vai no arquivo e na assinatura)
            <input value={f.nome} onChange={(e) => mudar({ nome: e.target.value })} className={campo} />
          </label>
          <textarea value={f.curriculo} onChange={(e) => mudar({ curriculo: e.target.value })} rows={14} className={`${campo} font-mono text-xs`} />
        </Cartao>

        <Cartao>
          <h2 className="font-medium">O que buscar (só remoto)</h2>
          <label className="mt-2 block text-sm text-slate-400">
            Uma busca por linha: termo | local (Brasil, América Latina ou Worldwide)
            <textarea value={buscas} onChange={(e) => setBuscas(e.target.value)} rows={8} className={`${campo} font-mono text-xs`} />
          </label>
          <label className="mt-3 block text-sm text-slate-400">
            O título precisa ter uma destas
            <textarea value={f.palavras.join(', ')} onChange={(e) => mudar({ palavras: paraLista(e.target.value) })} rows={3} className={campo} />
          </label>
          <label className="mt-3 block text-sm text-slate-400">
            Esconder se o título tiver
            <textarea value={f.excluir.join(', ')} onChange={(e) => mudar({ excluir: paraLista(e.target.value) })} rows={2} className={campo} />
          </label>
        </Cartao>

        <Cartao>
          <h2 className="font-medium">Nota do Claude</h2>
          <p className="mt-2 text-sm text-slate-400">Contratos que você prefere</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {CONTRATOS.map((c) => {
              const ativo = f.contratos.includes(c)
              return (
                <button
                  key={c}
                  onClick={() => mudar({ contratos: ativo ? f.contratos.filter((x) => x !== c) : [...f.contratos, c] })}
                  className={`rounded-full px-3 py-1 text-sm ${ativo ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
                >
                  {NOME_CONTRATO[c]}
                </button>
              )
            })}
          </div>
          <label className="mt-3 block text-sm text-slate-400">
            Valor mínimo por mês (R$, 0 = tanto faz)
            <input type="number" min={0} value={f.salarioMinimo} onChange={(e) => mudar({ salarioMinimo: Number(e.target.value) || 0 })} className={campo} />
          </label>
          <label className="mt-3 block text-sm text-slate-400">
            Critérios
            <textarea value={f.criterios} onChange={(e) => mudar({ criterios: e.target.value })} rows={4} className={campo} />
          </label>
          <label className="mt-3 block text-sm text-slate-400">
            Minutos entre arrastar e o e-mail sair (tempo para desfazer)
            <input type="number" min={0} max={240} value={f.atrasoEnvio} onChange={(e) => mudar({ atrasoEnvio: Number(e.target.value) || 0 })} className={campo} />
          </label>
        </Cartao>

        <button
          onClick={() => salvar.mutate({ ...f, buscas: textoParaBuscas(buscas) })}
          disabled={salvar.isPending}
          className="w-full rounded-2xl bg-emerald-500 py-3 font-semibold text-slate-950"
        >
          Salvar
        </button>
        {msg && <p className="text-center text-sm text-slate-300">{msg}</p>}

        <Gmail />
      </div>
    </>
  )
}

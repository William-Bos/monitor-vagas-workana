import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { ativarAvisos, desativarAvisos, ehIphone, inscricaoAtual, instaladoNaTela, pushSuportado } from '../push'
import type { Filtros } from '../../lib/tipos'
import { Carregando, Cartao, Topo } from '../componentes/ui'
import { AjustesEmprego } from './AjustesEmprego'

const paraTexto = (l: string[]) => l.join(', ')
const paraLista = (t: string) => t.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)

export function Avisos() {
  const [ativo, setAtivo] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    inscricaoAtual().then((i) => setAtivo(!!i)).catch(() => setAtivo(false))
  }, [])

  async function acao(fn: () => Promise<unknown>, sucesso: string) {
    setOcupado(true)
    setMsg('')
    try {
      await fn()
      setMsg(sucesso)
      setAtivo(!!(await inscricaoAtual()))
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Cartao>
      <h2 className="font-medium">Avisos neste aparelho</h2>
      {!pushSuportado() ? (
        <p className="mt-2 text-sm text-amber-300">
          {ehIphone() && !instaladoNaTela()
            ? 'No iPhone, os avisos só funcionam com o app instalado: toque em Compartilhar e depois em "Adicionar à Tela de Início". Abra por lá e volte aqui.'
            : 'Este navegador não aceita notificações push.'}
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-400">
            {ativo ? 'Ligados. Você recebe um aviso quando chegar vaga que combina.' : 'Desligados.'}
          </p>
          <div className="mt-3 flex gap-2">
            {ativo ? (
              <>
                <button disabled={ocupado} onClick={() => acao(api.testarPush, 'Aviso de teste enviado.')} className="flex-1 rounded-xl bg-slate-800 py-2.5 text-sm">
                  Enviar teste
                </button>
                <button disabled={ocupado} onClick={() => acao(desativarAvisos, 'Avisos desligados.')} className="flex-1 rounded-xl bg-slate-800 py-2.5 text-sm">
                  Desligar
                </button>
              </>
            ) : (
              <button disabled={ocupado || ativo === null} onClick={() => acao(ativarAvisos, 'Avisos ligados!')} className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950">
                Ligar avisos
              </button>
            )}
          </div>
        </>
      )}
      {msg && <p className="mt-2 text-sm text-slate-300">{msg}</p>}
    </Cartao>
  )
}

function Extensao() {
  const cliente = useQueryClient()
  const [ver, setVer] = useState(false)
  const [copiada, setCopiada] = useState(false)
  const { data } = useQuery({ queryKey: ['chave-extensao'], queryFn: api.chaveExtensao })
  const nova = useMutation({
    mutationFn: api.novaChaveExtensao,
    onSuccess: (d) => cliente.setQueryData(['chave-extensao'], d),
  })
  async function copiar() {
    if (!data) return
    await navigator.clipboard.writeText(data.chave)
    setCopiada(true)
    setTimeout(() => setCopiada(false), 2000)
  }
  return (
    <Cartao>
      <h2 className="font-medium">Extensão do Chrome</h2>
      <p className="mt-1 text-sm text-slate-400">
        Cole na extensão o endereço deste app (<span className="text-slate-200">{location.origin}</span>) e a chave abaixo.
      </p>
      <div className="mt-3 flex gap-2">
        <code className="flex-1 truncate rounded-xl bg-slate-950 px-3 py-2.5 text-sm">
          {data ? (ver ? data.chave : '•'.repeat(24)) : '…'}
        </code>
        <button onClick={() => setVer(!ver)} className="rounded-xl bg-slate-800 px-3 text-sm">{ver ? 'Esconder' : 'Ver'}</button>
        <button onClick={copiar} className="rounded-xl bg-slate-800 px-3 text-sm">{copiada ? 'Copiada' : 'Copiar'}</button>
      </div>
      <button
        onClick={() => confirm('Gerar outra chave? A extensão para até você colar a nova.') && nova.mutate()}
        className="mt-2 text-xs text-slate-500 underline"
      >
        Gerar outra chave
      </button>
    </Cartao>
  )
}

function Campo({ rotulo, dica, children }: { rotulo: string; dica?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{rotulo}</span>
      {dica && <span className="block text-xs text-slate-500">{dica}</span>}
      <div className="mt-1.5">{children}</div>
    </label>
  )
}

const entrada = 'w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm outline-none focus:border-emerald-400'

function FormFiltros({ inicial }: { inicial: Filtros }) {
  const cliente = useQueryClient()
  const [f, setF] = useState(inicial)
  const [incluir, setIncluir] = useState(paraTexto(inicial.incluir))
  const [excluir, setExcluir] = useState(paraTexto(inicial.excluir))
  const salvar = useMutation({
    mutationFn: () => api.salvarFiltros({ ...f, incluir: paraLista(incluir), excluir: paraLista(excluir) }),
    onSuccess: (novo) => {
      cliente.setQueryData(['filtros'], novo)
      cliente.invalidateQueries({ queryKey: ['vagas'] })
    },
  })
  const area = (a: string) =>
    setF({ ...f, areas: f.areas.includes(a) ? f.areas.filter((x) => x !== a) : [...f.areas, a] })
  const idioma = (i: string) =>
    setF({ ...f, idiomas: f.idiomas.includes(i) ? f.idiomas.filter((x) => x !== i) : [...f.idiomas, i] })

  return (
    <Cartao className="space-y-4">
      <h2 className="font-medium">Filtros</h2>
      <Campo rotulo="Palavras que interessam" dica="Separe por vírgula. Basta uma aparecer no título, descrição ou habilidades.">
        <textarea rows={4} value={incluir} onChange={(e) => setIncluir(e.target.value)} className={entrada} />
      </Campo>
      <Campo rotulo="Palavras que descartam" dica="Se aparecer qualquer uma, a vaga não avisa.">
        <textarea rows={2} value={excluir} onChange={(e) => setExcluir(e.target.value)} className={entrada} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Orçamento mínimo (R$)" dica="0 = sem mínimo">
          <input type="number" min={0} inputMode="numeric" value={f.orcamentoMinimo} onChange={(e) => setF({ ...f, orcamentoMinimo: Number(e.target.value) || 0 })} className={entrada} />
        </Campo>
        <Campo rotulo="Sua hora (R$)" dica="Base do preço: horas que cabem no orçamento">
          <input type="number" min={1} inputMode="numeric" value={f.valorHora} onChange={(e) => setF({ ...f, valorHora: Number(e.target.value) || 0 })} className={entrada} />
        </Campo>
        <Campo rotulo="Dólar em reais" dica="Para converter USD">
          <input type="number" min={0.01} step={0.01} inputMode="decimal" value={f.cotacaoDolar} onChange={(e) => setF({ ...f, cotacaoDolar: Number(e.target.value) || 0 })} className={entrada} />
        </Campo>
        <Campo rotulo="Máximo de propostas" dica="Vazio = sem limite">
          <input type="number" min={0} inputMode="numeric" value={f.maxPropostas ?? ''} onChange={(e) => setF({ ...f, maxPropostas: e.target.value === '' ? null : Number(e.target.value) })} className={entrada} />
        </Campo>
        <Campo rotulo="Vagas por hora">
          <button type="button" onClick={() => setF({ ...f, aceitarPorHora: !f.aceitarPorHora })} className={`${entrada} text-left`}>
            {f.aceitarPorHora ? 'Aceito' : 'Não quero'}
          </button>
        </Campo>
      </div>
      <Campo rotulo="Idioma das vagas">
        <div className="flex gap-2">
          {[['pt', 'Português'], ['es', 'Espanhol'], ['en', 'Inglês']].map(([i, nome]) => (
            <button key={i} type="button" onClick={() => idioma(i)} className={`flex-1 rounded-xl border py-2 text-sm ${f.idiomas.includes(i) ? 'border-emerald-400 text-emerald-300' : 'border-slate-700 text-slate-400'}`}>
              {nome}
            </button>
          ))}
        </div>
      </Campo>
      <Campo rotulo="Áreas da Workana" dica="Trabalho de qualquer área conta para a sua reputação na Workana.">
        <div className="flex flex-wrap gap-2">
          {[['it-programming', 'TI e Programação'], ['finance-management', 'Finanças e Adm.'], ['admin-support', 'Suporte Adm.']].map(([a, nome]) => (
            <button key={a} type="button" onClick={() => area(a)} className={`flex-1 whitespace-nowrap rounded-xl border px-2 py-2 text-sm ${f.areas.includes(a) ? 'border-emerald-400 text-emerald-300' : 'border-slate-700 text-slate-400'}`}>
              {nome}
            </button>
          ))}
        </div>
      </Campo>
      <Campo rotulo="Critérios de nota do Claude" dica="O que é vaga boa ou ruim para você. O Claude lê isso a cada análise.">
        <textarea rows={5} value={f.criterios} onChange={(e) => setF({ ...f, criterios: e.target.value })} className={entrada} />
      </Campo>
      <Campo rotulo="Sobre você" dica="Vai no começo do prompt, para o Claude saber o que você faz.">
        <textarea rows={3} value={f.perfil} onChange={(e) => setF({ ...f, perfil: e.target.value })} className={entrada} />
      </Campo>
      <button onClick={() => salvar.mutate()} disabled={salvar.isPending || f.idiomas.length === 0 || f.areas.length === 0} className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-slate-950 disabled:opacity-50">
        {salvar.isPending ? 'Salvando…' : salvar.isSuccess ? 'Salvo ✓' : 'Salvar filtros'}
      </button>
      {salvar.error && <p className="text-sm text-rose-400">{salvar.error.message}</p>}
    </Cartao>
  )
}

function ConectorClaude() {
  const cliente = useQueryClient()
  const { data } = useQuery({ queryKey: ['conector'], queryFn: api.conector })
  const [copiado, setCopiado] = useState(false)
  const desligar = useMutation({ mutationFn: api.desconectarClaude, onSuccess: () => cliente.invalidateQueries({ queryKey: ['conector'] }) })
  return (
    <Cartao>
      <h2 className="font-medium">Conector do Claude</h2>
      <p className="mt-1 text-sm text-slate-400">
        No Claude: Configurações → Conectores → Adicionar conector personalizado. Cole este endereço e, quando pedir, digite a senha deste app.
      </p>
      {data && (
        <>
          <div className="mt-3 flex gap-2">
            <code className="flex-1 truncate rounded-xl bg-slate-950 px-3 py-2.5 text-sm text-slate-300">{data.url}</code>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(data.url)
                setCopiado(true)
                setTimeout(() => setCopiado(false), 2000)
              }}
              className="rounded-xl bg-slate-800 px-3 text-sm"
            >
              {copiado ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {data.ultimoUso ? `Conectado · último acesso ${new Date(data.ultimoUso).toLocaleString('pt-BR')}` : 'Ainda não conectado.'}
          </p>
          {data.ultimoUso && (
            <button onClick={() => desligar.mutate()} className="mt-2 text-sm text-rose-300">
              Desconectar o Claude
            </button>
          )}
        </>
      )}
    </Cartao>
  )
}

export default function Ajustes() {
  const navegar = useNavigate()
  const { data } = useQuery({ queryKey: ['filtros'], queryFn: api.filtros })
  return (
    <>
      <Topo titulo="Ajustes" voltar />
      <div className="space-y-4">
        <Avisos />
        <Extensao />
        <ConectorClaude />
        <h2 className="pt-4 text-lg font-semibold text-emerald-300">Workana</h2>
        {data ? <FormFiltros inicial={data} /> : <Carregando />}
      </div>
      <AjustesEmprego />
      <div className="mt-6">
        <button onClick={() => api.sair().then(() => navegar('/entrar'))} className="w-full rounded-xl border border-slate-800 py-3 text-sm text-slate-400">
          Sair
        </button>
      </div>
    </>
  )
}

import type { Emprego, FiltrosEmprego, MetricasEmprego, SituacaoEmpregos, StatusEmprego } from '../lib/tipos-emprego'
import type { Execucao, Filtros, Metricas, Proposta, Relatorio, Status, Traducao, Vaga } from '../lib/tipos'

import type { BuscaProspeccao, StatusEmpresa } from '../lib/tipos-prospeccao'
import { detectarIdioma } from '../lib/idioma'
import { traduzirSemChave } from '../lib/tradutores'

export class NaoAutorizado extends Error {}

async function chamar<T>(caminho: string, metodo = 'GET', corpo?: unknown): Promise<T> {
  const r = await fetch(`/api/${caminho}`, {
    method: metodo,
    credentials: 'same-origin',
    headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  if (r.status === 401 && caminho !== 'login') throw new NaoAutorizado('Faça login')
  const dado = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(dado.erro ?? `Erro ${r.status}`)
  return dado as T
}

/**
 * Traduzir: o servidor tenta primeiro; se o tradutor recusar o IP dele (502),
 * traduz aqui no navegador (IP de casa/celular, que eles aceitam) e manda o resultado para guardar.
 */
async function comReserva(caminho: string, titulo: string, descricao: string): Promise<unknown> {
  try {
    return await chamar(caminho, 'POST')
  } catch (e) {
    if (e instanceof NaoAutorizado || !/tradutor/i.test((e as Error).message)) throw e
  }
  const idioma = detectarIdioma(`${titulo}\n${descricao}`)
  let t
  try {
    t = await traduzirSemChave(titulo, descricao, idioma)
  } catch {
    throw new Error('O tradutor não respondeu agora. Tente de novo em instantes.')
  }
  return chamar(caminho, 'POST', t)
}

export interface ListaVagas {
  vagas: Vaga[]
  execucao: Execucao | null
  contagem: Partial<Record<Status | 'propostas', number>>
}

export interface ListaEmpregos {
  empregos: Emprego[]
  contagem: Partial<Record<StatusEmprego, number>>
  situacao: SituacaoEmpregos
}

export const api = {
  entrar: (senha: string) => chamar<{ ok: true }>('login', 'POST', { senha }),
  sair: () => chamar<{ ok: true }>('sair', 'POST'),
  vagas: (status: Status) => chamar<ListaVagas>(`vagas?status=${status}`),
  vaga: (id: number) => chamar<{ vaga: Vaga; prompt: string; proposta: Proposta | null }>(`vaga?id=${id}`),
  propostas: () => chamar<{ itens: { vaga: Vaga; proposta: Proposta | null }[] }>('propostas'),
  criarGrupo: (ids: number[]) => chamar<{ numero: number; pedido: string }>('grupos', 'POST', { ids }),
  filaEnvio: (ids: number[], tirar = false) => chamar<{ mudadas: number; naFila: number; preenchidas: number }>('envio', 'POST', { ids, tirar }),
  grupos: () => chamar<{ fila: number; grupos: { numero: number; total: number; prontas: number; criadoEm: string; pedido: string }[] }>('grupos'),
  outraVersao: (id: number, pedido: string) => chamar<{ ok: boolean }>(`vaga?id=${id}`, 'PATCH', { outraVersao: pedido }),
  mudarStatus: (id: number, status: Status, valor?: number) => chamar<{ ok: true; status: Status }>(`vaga?id=${id}`, 'PATCH', { status, valor }),
  voltarStatus: (id: number) => chamar<{ ok: true; status: Status }>(`vaga?id=${id}`, 'PATCH', { voltar: true }),
  pedirDetalhe: (id: number) => chamar<{ ok: boolean }>(`vaga?id=${id}`, 'PATCH', { detalhe: true }),
  traduzir: (v: { id: number; titulo: string; descricao: string | null }) =>
    comReserva(`vaga?id=${v.id}`, v.titulo, v.descricao ?? '') as Promise<{ traducao: Traducao }>,
  novidades: () => chamar<{ novidades: { id: string; data: string; titulo: string; itens: string[] }[] }>('novidades'),
  metricas: () => chamar<Metricas>('metricas'),
  filtros: () => chamar<Filtros>('filtros'),
  salvarFiltros: (f: Filtros) => chamar<Filtros>('filtros', 'PUT', f),
  chavePush: () => chamar<{ chavePublica: string }>('push'),
  inscrever: (i: PushSubscriptionJSON) => chamar<{ ok: true }>('push', 'POST', i),
  desinscrever: (endpoint: string) => chamar<{ ok: true }>('push', 'DELETE', { endpoint }),
  chaveExtensao: () => chamar<{ chave: string }>('chave-extensao'),
  novaChaveExtensao: () => chamar<{ chave: string }>('chave-extensao', 'POST'),
  relatorios: (area: 'workana' | 'empregos' = 'workana') => chamar<{ relatorios: Relatorio[] }>(`relatorios?area=${area}`),
  metricasEmprego: () => chamar<MetricasEmprego>('empregos-metricas'),
  conector: () => chamar<{ url: string; ultimoUso: string | null }>('conector'),
  desconectarClaude: () => chamar<{ ok: true }>('conector', 'POST'),
  empregos: (status: StatusEmprego) => chamar<ListaEmpregos>(`empregos?status=${status}`),
  emprego: (id: number) => chamar<{ emprego: Emprego }>(`empregos?id=${id}`),
  mudarEmprego: (id: number, status: StatusEmprego) => chamar<{ ok: true; status: StatusEmprego }>(`empregos?id=${id}`, 'PATCH', { status }),
  voltarEmprego: (id: number) => chamar<{ ok: true; status: StatusEmprego }>(`empregos?id=${id}`, 'PATCH', { voltar: true }),
  traduzirEmprego: (e: { id: number; titulo: string; descricao: string | null }) =>
    comReserva(`empregos?id=${e.id}`, e.titulo, e.descricao ?? '') as Promise<{ traducao: { titulo: string; descricao: string } }>,
  detalheEmprego: (id: number) => chamar<{ ok: boolean }>(`empregos?id=${id}`, 'PATCH', { detalhe: true }),
  filtrosEmprego: () => chamar<FiltrosEmprego>('empregos-filtros'),
  salvarFiltrosEmprego: (f: FiltrosEmprego) => chamar<FiltrosEmprego>('empregos-filtros', 'PUT', f),
  chaveGmail: () => chamar<{ chave: string; script: string }>('chave-gmail'),
  novaChaveGmail: () => chamar<{ chave: string }>('chave-gmail', 'POST'),
  testarPush: () => chamar<{ enviados: number }>('push', 'POST', { teste: true }),
  prospeccao: () => chamar<{ buscas: BuscaProspeccao[] }>('prospeccao'),
  novaBusca: (b: { cidade: string; ramo: string; quantidade: number; observacao?: string }) =>
    chamar<{ busca: BuscaProspeccao; pedido: string }>('prospeccao', 'POST', b),
  statusEmpresa: (empresa: number, status: StatusEmpresa) => chamar<{ ok: true }>('prospeccao', 'PATCH', { empresa, status }),
  apagarBusca: (id: number) => chamar<{ ok: true }>(`prospeccao?busca=${id}`, 'DELETE'),
}

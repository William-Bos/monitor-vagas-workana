import type { Emprego, FiltrosEmprego, MetricasEmprego, SituacaoEmpregos, StatusEmprego } from '../lib/tipos-emprego'
import type { Execucao, Filtros, Metricas, Relatorio, Status, Traducao, Vaga } from '../lib/tipos'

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

export interface ListaVagas {
  vagas: Vaga[]
  execucao: Execucao | null
  contagem: Partial<Record<Status, number>>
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
  vaga: (id: number) => chamar<{ vaga: Vaga; prompt: string }>(`vaga?id=${id}`),
  mudarStatus: (id: number, status: Status) => chamar<{ ok: true; status: Status }>(`vaga?id=${id}`, 'PATCH', { status }),
  voltarStatus: (id: number) => chamar<{ ok: true; status: Status }>(`vaga?id=${id}`, 'PATCH', { voltar: true }),
  pedirDetalhe: (id: number) => chamar<{ ok: boolean }>(`vaga?id=${id}`, 'PATCH', { detalhe: true }),
  traduzir: (id: number) => chamar<{ traducao: Traducao }>(`vaga?id=${id}`, 'POST'),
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
  traduzirEmprego: (id: number) => chamar<{ traducao: { titulo: string; descricao: string } }>(`empregos?id=${id}`, 'POST'),
  detalheEmprego: (id: number) => chamar<{ ok: boolean }>(`empregos?id=${id}`, 'PATCH', { detalhe: true }),
  filtrosEmprego: () => chamar<FiltrosEmprego>('empregos-filtros'),
  salvarFiltrosEmprego: (f: FiltrosEmprego) => chamar<FiltrosEmprego>('empregos-filtros', 'PUT', f),
  chaveGmail: () => chamar<{ chave: string; script: string }>('chave-gmail'),
  novaChaveGmail: () => chamar<{ chave: string }>('chave-gmail', 'POST'),
  testarPush: () => chamar<{ enviados: number }>('push', 'POST', { teste: true }),
}

export const STATUS = ['nova', 'interessa', 'proposta_enviada', 'descartada'] as const
export type Status = (typeof STATUS)[number]

export const NOME_STATUS: Record<Status, string> = {
  nova: 'Nova',
  interessa: 'Interessa',
  proposta_enviada: 'Proposta enviada',
  descartada: 'Descartada',
}

/** Vaga como sai da Workana, antes de ir para o banco. */
export interface VagaExtraida {
  slug: string
  titulo: string
  descricao: string
  url: string
  orcamentoTexto: string | null
  orcamentoMin: number | null
  orcamentoMax: number | null
  moeda: string | null
  porHora: boolean
  habilidades: string[]
  pais: string | null
  cliente: string | null
  propostas: number | null
  publicadaTexto: string | null
  urgente: boolean
  pagamentoVerificado: boolean | null
}

/** Vaga como o app recebe da API. */
export interface Vaga extends VagaExtraida {
  id: number
  status: Status
  encontradaEm: string
  combina: boolean
  motivo: string
  palavras: string[]
}

export interface Filtros {
  /** Entra se tiver pelo menos uma destas (vazio = entra tudo). */
  incluir: string[]
  /** Sai se tiver qualquer uma destas. */
  excluir: string[]
  /** Em reais. 0 = sem mínimo. Compara com o maior valor da faixa. */
  orcamentoMinimo: number
  /** Para converter orçamentos em dólar ou euro. */
  cotacaoDolar: number
  aceitarPorHora: boolean
  /** Ignora vagas que já têm mais propostas que isso. null = sem limite. */
  maxPropostas: number | null
  /** Idiomas das vagas lidas na Workana: pt, es, en. */
  idiomas: string[]
  /** Vai no começo do prompt para o Claude. */
  perfil: string
}

export interface Execucao {
  inicio: string
  fim: string | null
  encontradas: number
  novas: number
  notificadas: number
  erro: string | null
}

export interface Metricas {
  lidas: number
  combinam: number
  interessa: number
  enviadas: number
  descartadas: number
  enviadasHoje: number
  enviadas7d: number
  enviadas30d: number
  /** Minutos entre a vaga aparecer e você marcar "proposta enviada" (mediana). */
  minutosAteEnviar: number | null
  /** Valor médio (em reais) das vagas em que mandou proposta, pelo maior valor da faixa. */
  ticketMedio: number | null
  /** Últimos 14 dias, do mais antigo ao mais novo. */
  porDia: { dia: string; lidas: number; enviadas: number; descartadas: number }[]
}

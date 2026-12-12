export const STATUS = ['nova', 'interessa', 'proposta_enviada', 'aprovada', 'descartada'] as const
export type Status = (typeof STATUS)[number]

export const NOME_STATUS: Record<Status, string> = {
  nova: 'Nova',
  interessa: 'Interessa',
  proposta_enviada: 'Proposta enviada',
  aprovada: 'Aprovada',
  descartada: 'Descartada',
}

/**
 * Fluxo da vaga:  Nova → Interessa → Enviada → Aprovada (ganhou, com o valor recebido),  e Nova/Interessa → Descartada.
 * Para a frente é sempre um passo novo no histórico. Para trás ("Voltar" e
 * "Recuperar") desfaz o último passo: a vaga volta para onde estava e o passo
 * some do histórico, então as métricas não contam o que foi desfeito.
 */
export const PROXIMOS: Record<Status, readonly Status[]> = {
  nova: ['interessa', 'proposta_enviada', 'descartada'],
  interessa: ['proposta_enviada', 'descartada'],
  proposta_enviada: ['aprovada'],
  aprovada: [],
  descartada: [],
}

/** Abas que têm "voltar um passo" (as outras não têm para onde voltar). */
export const PODE_VOLTAR: Record<Status, string | null> = {
  nova: null,
  interessa: '↩ Voltar para Novas',
  proposta_enviada: '↩ Não enviei',
  aprovada: '↩ Não ganhei',
  descartada: '↩ Recuperar',
}

/** Rótulo do botão que leva a vaga para cada status. */
export const ROTULO_ACAO: Record<Status, string> = {
  nova: 'Nova',
  interessa: '✓ Interessa',
  proposta_enviada: '✓ Enviei',
  aprovada: '✓ Ganhei',
  descartada: '✗ Descartar',
}

/** O que cada lado do arraste faz em cada aba. */
export type Gesto = { status: Status; valor?: number } | { voltar: true }
export const ARRASTE: Record<Status, { direita: Gesto | null; esquerda: Gesto | null }> = {
  nova: { direita: { status: 'interessa' }, esquerda: { status: 'descartada' } },
  interessa: { direita: { status: 'proposta_enviada' }, esquerda: { status: 'descartada' } },
  proposta_enviada: { direita: { status: 'aprovada' }, esquerda: { voltar: true } },
  aprovada: { direita: null, esquerda: { voltar: true } },
  descartada: { direita: { voltar: true }, esquerda: null },
}

export function rotuloGesto(aba: Status, g: Gesto): string {
  return 'voltar' in g ? (PODE_VOLTAR[aba] ?? '↩ Voltar') : ROTULO_ACAO[g.status]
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
  /** Última mudança de etapa (data do descarte na Lixeira). */
  atualizadaEm: string
  /** Quanto recebeu, quando a vaga está em Aprovadas. */
  valorGanho: number | null
  /** Quando foi publicada na Workana (estimado); se não der para saber, igual a encontradaEm. */
  publicadaEm: string
  combina: boolean
  motivo: string
  palavras: string[]
  /** Análise que o Claude gravou pelo conector (null = ainda não analisada). */
  analise: Analise | null
  /** Título e descrição em português, quando a vaga veio em outro idioma. */
  traducao: Traducao | null
  /** true = a extensão já leu a página da vaga; false = só o resumo da lista. */
  descricaoCompleta: boolean
  /** Pediu a descrição completa e a extensão ainda não buscou. */
  detalhePedido: boolean
  /** O Claude já deixou proposta + mockup prontos. */
  temProposta: boolean
}

/** Tela de mockup em HTML (o app transforma em imagem para salvar). */
export interface Mockup {
  titulo: string
  formato: 'desktop' | 'celular'
  html: string
  /** Endereço da imagem já gerada (o app gera uma vez e guarda). */
  png?: string
}

export interface Proposta {
  /** Texto para enviar, no idioma da vaga. */
  texto: string
  /** Quando a proposta está em outro idioma: a mesma em português, só para ler. */
  textoPt: string | null
  mockups: Mockup[]
  valorReais: number | null
  prazoDias: number | null
  horas: number | null
  observacao: string | null
  refazer: boolean
  pedido: string | null
  criadaEm: string
  /** Envio com IA: 'fila' = esperando o Claude no Chrome; 'preenchida' = formulário pronto na Workana, falta clicar Enviar. */
  envioIa: 'fila' | 'preenchida' | null
}

export interface Analise {
  nota: number
  tipo: string | null
  esforcoHoras: number | null
  precoSugerido: number | null
  risco: string | null
  /** Uma frase: por que essa nota. */
  resumo: string
  /** Tópicos: o que é bom, o que é ruim, perguntas para o cliente e como resolver. */
  pontosBons: string[]
  pontosRuins: string[]
  perguntas: string[]
  solucao: string | null
  /** Observações livres do Claude (o "campo obs"). */
  obs: string | null
  etiquetas: string[]
  rascunho: string | null
  criadaEm: string
}

export interface Traducao {
  idiomaOriginal: string | null
  titulo: string
  descricao: string
}

export interface Relatorio {
  id: number
  inicio: string | null
  fim: string
  resumo: string
  destaques: { id: number; titulo: string; nota: number | null }[]
  criadoEm: string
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
  /** Quanto vale sua hora, em reais. Base do preço sugerido. */
  valorHora: number
  aceitarPorHora: boolean
  /** Ignora vagas que já têm mais propostas que isso. null = sem limite. */
  maxPropostas: number | null
  /** Idiomas das vagas lidas na Workana: pt, es, en. */
  idiomas: string[]
  /** Áreas da Workana lidas (it-programming, finance-management, admin-support). */
  areas: string[]
  /** O que o Claude deve levar em conta para dar nota às vagas (texto livre). */
  criterios: string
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
  aprovadas: number
  ganhoTotal: number
  ganho30d: number
  /** Aprovadas ÷ propostas enviadas (incluindo as aprovadas), em %. */
  taxaAprovacao: number | null
  /** Últimos 14 dias, do mais antigo ao mais novo. */
  porDia: { dia: string; lidas: number; enviadas: number; descartadas: number }[]
}

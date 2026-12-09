// Vagas de emprego (LinkedIn): tipos usados pelo servidor e pelo app.

export const STATUS_EMPREGO = ['nova', 'quero', 'enviada', 'descartada'] as const
export type StatusEmprego = (typeof STATUS_EMPREGO)[number]

export const NOME_STATUS_EMPREGO: Record<StatusEmprego, string> = {
  nova: 'Novas',
  quero: 'Quero',
  enviada: 'Enviadas',
  descartada: 'Descartadas',
}

/**
 * Fluxo: Nova → Quero (prepara e manda o currículo) → Enviada; Nova/Quero → Descartada.
 * "Voltar" desfaz: Quero → Nova cancela o envio se ainda não saiu; Descartada → Nova.
 */
export const PROXIMOS_EMPREGO: Record<StatusEmprego, readonly StatusEmprego[]> = {
  nova: ['quero', 'enviada', 'descartada'],
  quero: ['enviada', 'descartada'],
  enviada: [],
  descartada: [],
}

export type Modalidade = 'remoto' | 'hibrido' | 'presencial'
export type Contrato = 'pj' | 'clt' | 'freela' | 'estagio' | 'pj_ou_clt'

export const NOME_CONTRATO: Record<Contrato, string> = {
  pj: 'PJ',
  clt: 'CLT',
  freela: 'Freela',
  estagio: 'Estágio',
  pj_ou_clt: 'PJ ou CLT',
}
export const NOME_MODALIDADE: Record<Modalidade, string> = { remoto: 'Remoto', hibrido: 'Híbrido', presencial: 'Presencial' }

/** Vaga como sai da página do LinkedIn, antes de ir para o banco. */
export interface EmpregoExtraido {
  codigo: string
  titulo: string
  empresa: string | null
  local: string | null
  modalidade: Modalidade | null
  salarioTexto: string | null
  url: string
  simplificada: boolean
  /** Data que o LinkedIn mostra (aaaa-mm-dd) ou texto relativo ("há 2 horas"). */
  publicadaData: string | null
  publicadaTexto: string | null
}

/** O que a página da vaga acrescenta. */
export interface DetalheEmprego {
  descricao: string
  nivel: string | null
  tipoEmprego: string | null
  candidaturaUrl: string | null
  simplificada: boolean
  emails: string[]
}

export interface AnaliseEmprego {
  nota: number
  resumo: string
  pontosBons: string[]
  pontosRuins: string[]
  etiquetas: string[]
  emailAssunto: string | null
  emailCorpo: string | null
  curriculoMd: string | null
  criadaEm: string
}

export type SituacaoCandidatura = 'preparando' | 'na_fila' | 'pelo_site' | 'enviada' | 'cancelada' | 'erro'

export const NOME_SITUACAO: Record<SituacaoCandidatura, string> = {
  preparando: 'Claude preparando e-mail e currículo',
  na_fila: 'Na fila do Gmail',
  pelo_site: 'Sem e-mail: candidate-se pelo link',
  enviada: 'Currículo enviado',
  cancelada: 'Cancelada',
  erro: 'Erro no envio',
}

export interface Candidatura {
  id: number
  situacao: SituacaoCandidatura
  para: string | null
  assunto: string | null
  corpo: string | null
  curriculoMd: string | null
  enviarApos: string | null
  enviadaEm: string | null
  erro: string | null
}

export type TipoResposta = 'entrevista' | 'teste' | 'pedido_info' | 'recusa' | 'visualizada' | 'recebida' | 'outro'

export const NOME_RESPOSTA: Record<TipoResposta, string> = {
  entrevista: 'Chamaram para entrevista',
  teste: 'Mandaram um teste',
  pedido_info: 'Pediram mais informações',
  recusa: 'Não seguiram',
  visualizada: 'Viram sua candidatura',
  recebida: 'Confirmaram o recebimento',
  outro: 'Resposta',
}

export interface RespostaEmail {
  id: number
  empregoId: number | null
  de: string
  assunto: string
  trecho: string
  recebidaEm: string
  tipo: TipoResposta
  /** true = o Claude já leu e classificou; false = palpite pelas regras. */
  confirmada: boolean
  resumo: string | null
  vista: boolean
}

export interface Emprego {
  id: number
  codigo: string
  fonte: string
  titulo: string
  empresa: string | null
  local: string | null
  modalidade: Modalidade | null
  contrato: Contrato | null
  nivel: string | null
  salarioTexto: string | null
  descricao: string
  descricaoCompleta: boolean
  url: string
  candidaturaUrl: string | null
  simplificada: boolean
  emailContato: string | null
  publicadaEm: string
  encontradaEm: string
  status: StatusEmprego
  combina: boolean
  motivo: string
  /** Título e descrição em português, quando a vaga veio em outro idioma e você tocou em Traduzir. */
  traducao: { titulo: string; descricao: string } | null
  analise: AnaliseEmprego | null
  candidatura: Candidatura | null
  respostas: RespostaEmail[]
}

export interface BuscaLinkedin {
  /** Texto da busca, ex.: "desenvolvedor python". */
  termo: string
  /** "Brasil" ou "Porto Alegre, Rio Grande do Sul, Brasil". */
  local: string
  modalidades: Modalidade[]
}

export interface FiltrosEmprego {
  /** Liga a leitura do LinkedIn pela extensão. */
  ativo: boolean
  buscas: BuscaLinkedin[]
  /** O título precisa ter pelo menos uma (vazio = qualquer). */
  palavras: string[]
  /** Título com alguma destas fica de fora (ex.: sênior). */
  excluir: string[]
  /** Contratos que você prefere: ganham nota maior do Claude. */
  contratos: Contrato[]
  /** Por mês, em reais. 0 = não importa. */
  salarioMinimo: number
  /** Currículo base em texto/Markdown: o Claude adapta para cada vaga. */
  curriculo: string
  /** Nome para o arquivo do currículo e a assinatura do e-mail. */
  nome: string
  /** Minutos entre arrastar e o e-mail sair (dá tempo de desfazer). */
  atrasoEnvio: number
  /** Critérios extras para a nota do Claude. */
  criterios: string
}

export interface SituacaoEmpregos {
  ultimaLeitura: { em: string; busca: string | null; encontradas: number; novas: number; erro: string | null } | null
  gmail: { ultimoContato: string | null }
}

export interface MetricasEmprego {
  lidas: number
  combinam: number
  /** Vagas com nota 8 ou mais. */
  boas: number
  notaMedia: number | null
  quero: number
  enviadas: number
  porEmail: number
  descartadas: number
  enviadasHoje: number
  enviadas7d: number
  enviadas30d: number
  /** Candidaturas que tiveram resposta de verdade (sem contar "recebemos" e "visualizou"). */
  comResposta: number
  /** Quantas candidaturas tiveram cada tipo de resposta. */
  respostas: Partial<Record<TipoResposta, number>>
  porDia: { dia: string; lidas: number; enviadas: number; respostas: number }[]
}

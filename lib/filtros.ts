import { normalizar } from './texto.js'
import type { Filtros, VagaExtraida } from './tipos.js'

export const FILTROS_PADRAO: Filtros = {
  incluir: [
    'python', 'fastapi', 'django', 'flask', 'java', 'spring', 'react', 'angular', 'typescript', 'javascript',
    'node', 'api', 'integração', 'automação', 'automatizar', 'robô', 'bot', 'chatbot', 'whatsapp', 'n8n',
    'scraping', 'raspagem', 'sistema', 'dashboard', 'painel', 'postgres', 'sql', 'banco de dados', 'erp',
    'crm', 'planilha', 'excel', 'ia', 'inteligência artificial', 'chatgpt', 'llm',
    'power bi', 'google sheets', 'vba', 'macro', 'relatório', 'financeiro', 'fluxo de caixa', 'processos',
  ],
  excluir: ['wordpress', 'elementor', 'wix', 'logo', 'logotipo'],
  orcamentoMinimo: 0,
  cotacaoDolar: 5.5,
  valorHora: 50,
  aceitarPorHora: true,
  maxPropostas: null,
  idiomas: ['pt'],
  areas: ['it-programming', 'finance-management'],
  criterios:
    'Nota alta: automação, robôs, integrações por API, atendente de WhatsApp com IA, sistemas web e painéis ' +
    'com Python/Java/React/Angular. Em Finanças e Administração também valem: planilhas e dashboards ' +
    '(Excel, Google Sheets, Power BI), relatórios e controles financeiros, automação de processos e aulas de SQL/Excel. ' +
    'Nota baixa ali: contabilidade com CRC, consultoria fiscal, assistente virtual ou digitação pura. Prefira cliente com pagamento verificado, descrição clara, poucas propostas ' +
    'e orçamento a partir de R$ 1.000. Nota baixa: só design, WordPress/Wix, sem escopo, prazo impossível ou ' +
    'orçamento muito abaixo do esforço.',
  perfil:
    'Sou desenvolvedor freelancer: Python (FastAPI), Java (Spring Boot), React e Angular, PostgreSQL, ' +
    'automações, robôs, integrações por API e atendentes de WhatsApp com IA.',
}

/** Junta o que veio salvo com o padrão, para nunca faltar campo. */
export function completarFiltros(parcial: Partial<Filtros> | null | undefined): Filtros {
  return { ...FILTROS_PADRAO, ...(parcial ?? {}) }
}

export interface Avaliacao {
  combina: boolean
  motivo: string
  /** Palavras de "incluir" que apareceram na vaga. */
  palavras: string[]
}

function escapar(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Procura a palavra inteira ("ia" não casa com "via"). */
export function contem(textoNormalizado: string, palavra: string): boolean {
  const p = normalizar(palavra.trim())
  if (!p) return false
  return new RegExp(`(^|[^a-z0-9])${escapar(p)}($|[^a-z0-9])`).test(textoNormalizado)
}

/** Faixa do cliente em reais (min e max; um deles pode faltar). */
export function faixaEmReais(vaga: Pick<VagaExtraida, 'orcamentoMin' | 'orcamentoMax' | 'moeda'>, cotacao: number) {
  const moeda = (vaga.moeda ?? '').toUpperCase()
  const fator = moeda === 'BRL' || moeda === 'R$' ? 1 : cotacao
  const conv = (x: number | null) => (x == null ? null : Math.round(x * fator))
  return { min: conv(vaga.orcamentoMin), max: conv(vaga.orcamentoMax) }
}

/**
 * Preço sugerido: o mínimo que o cliente ofereceu, em reais (você entra no valor dele).
 * horas = quantas horas cabem nesse preço com o seu valor da hora; é o tamanho do escopo a propor.
 */
/** A Workana fica com 20% do que o cliente paga. */
export const TAXA_WORKANA = 0.2

/**
 * Arredonda para um preço "bonito" e vendável, sempre para baixo (nunca passa do mínimo do cliente):
 * até R$ 1.000 de 50 em 50 (450, 750), até R$ 5.000 de 100 em 100 (1.200, 2.500), acima de 500 em 500.
 */
export function precoBonito(valor: number): number {
  const passo = valor < 1000 ? 50 : valor < 5000 ? 100 : 500
  return Math.max(passo, Math.floor(valor / passo) * passo)
}

/** Quanto o William recebe de fato depois da taxa da Workana. */
export const liquido = (preco: number) => Math.round(preco * (1 - TAXA_WORKANA))

export function sugerirPreco(vaga: Pick<VagaExtraida, 'orcamentoMin' | 'orcamentoMax' | 'moeda' | 'porHora'>, filtros: Pick<Filtros, 'cotacaoDolar' | 'valorHora'>) {
  const faixa = faixaEmReais(vaga, filtros.cotacaoDolar)
  const base = faixa.min ?? faixa.max
  if (base == null || base <= 0) return null
  if (vaga.porHora) return { porHora: true as const, faixa, preco: Math.floor(base), recebe: liquido(base), horas: null }
  const preco = precoBonito(base)
  // As horas saem do que ele RECEBE (preço − 20% da Workana) ÷ valor da hora.
  return { porHora: false as const, faixa, preco, recebe: liquido(preco), horas: Math.max(1, Math.floor(liquido(preco) / filtros.valorHora)) }
}

/** Converte para reais o maior valor da faixa (ou o único que houver). */
export function orcamentoEmReais(vaga: Pick<VagaExtraida, 'orcamentoMin' | 'orcamentoMax' | 'moeda'>, cotacao: number) {
  const valor = vaga.orcamentoMax ?? vaga.orcamentoMin
  if (valor == null) return null
  const moeda = (vaga.moeda ?? '').toUpperCase()
  return moeda === 'BRL' || moeda === 'R$' ? valor : valor * cotacao
}

export function avaliar(vaga: VagaExtraida, filtros: Filtros): Avaliacao {
  const texto = normalizar([vaga.titulo, vaga.descricao, vaga.habilidades.join(' ')].join('\n'))
  const palavras = filtros.incluir.filter((p) => contem(texto, p))

  const proibida = filtros.excluir.find((p) => contem(texto, p))
  if (proibida) return { combina: false, motivo: `Tem "${proibida}"`, palavras }

  if (filtros.incluir.length > 0 && palavras.length === 0) {
    return { combina: false, motivo: 'Nenhuma palavra-chave', palavras }
  }

  if (vaga.porHora && !filtros.aceitarPorHora) return { combina: false, motivo: 'É por hora', palavras }

  if (filtros.maxPropostas != null && vaga.propostas != null && vaga.propostas > filtros.maxPropostas) {
    return { combina: false, motivo: `Já tem ${vaga.propostas} propostas`, palavras }
  }

  if (filtros.orcamentoMinimo > 0 && !vaga.porHora) {
    const reais = orcamentoEmReais(vaga, filtros.cotacaoDolar)
    if (reais != null && reais < filtros.orcamentoMinimo) {
      return { combina: false, motivo: `Orçamento abaixo de R$ ${filtros.orcamentoMinimo}`, palavras }
    }
  }

  return { combina: true, motivo: palavras.length ? `Tem: ${palavras.slice(0, 4).join(', ')}` : 'Sem filtro', palavras }
}

const IDIOMAS = ['pt', 'es', 'en']
const AREAS = ['it-programming', 'finance-management', 'admin-support']

function lista(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null
  const limpas = v.map((x) => String(x).trim()).filter(Boolean)
  return [...new Set(limpas)].slice(0, 200)
}

/** Confere cada campo; devolve null se algo vier errado. */
export function validarFiltros(c: Partial<Filtros> | null): Filtros | null {
  if (!c) return null
  const incluir = lista(c.incluir)
  const excluir = lista(c.excluir)
  const idiomas = lista(c.idiomas)?.filter((i) => IDIOMAS.includes(i))
  const areas = c.areas === undefined ? FILTROS_PADRAO.areas : lista(c.areas)?.filter((a) => AREAS.includes(a))
  if (!areas?.length) return null
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null)
  const orcamentoMinimo = num(c.orcamentoMinimo)
  const cotacaoDolar = num(c.cotacaoDolar)
  const maxPropostas = c.maxPropostas === null ? null : num(c.maxPropostas)
  const valorHora = c.valorHora === undefined ? FILTROS_PADRAO.valorHora : num(c.valorHora)
  if (!valorHora) return null
  if (!incluir || !excluir || !idiomas?.length || orcamentoMinimo === null || !cotacaoDolar) return null
  if (maxPropostas === null && c.maxPropostas !== null) return null
  if (typeof c.aceitarPorHora !== 'boolean' || typeof c.perfil !== 'string') return null
  const criterios = typeof c.criterios === 'string' ? c.criterios.slice(0, 3000) : FILTROS_PADRAO.criterios
  return {
    incluir, excluir, idiomas, areas, orcamentoMinimo, cotacaoDolar, valorHora,
    maxPropostas: maxPropostas === null ? null : Math.floor(maxPropostas),
    aceitarPorHora: c.aceitarPorHora,
    perfil: c.perfil.slice(0, 2000),
    criterios,
  }
}


import * as cheerio from 'cheerio'
import type { VagaExtraida } from './tipos.js'

const BASE = 'https://www.workana.com'

/**
 * Áreas (categorias) da Workana que o vigia lê. A Workana aceita várias na mesma URL (category=a,b),
 * como faz com os idiomas: conferido na página real em 12/12/2026.
 */
export const AREAS_WORKANA: Record<string, string> = {
  'it-programming': 'TI e Programação',
  'finance-management': 'Finanças e Administração',
  'admin-support': 'Suporte Administrativo',
}

/**
 * Lista com todos os idiomas e áreas numa página só (a Workana aceita language=pt,en,es e category=a,b) e só das últimas 24 h.
 * Antes era uma página por idioma, alternando a cada olhada: cada idioma só era visto de 3 em 3 olhadas.
 * A Workana não ordena por data (mistura por relevância), então a vaga nova pode vir em qualquer posição da página.
 */
export function urlLista(idiomas: string | string[], pagina: number, areas: string[] = ['it-programming']): string {
  const lista = (Array.isArray(idiomas) ? idiomas : [idiomas]).filter(Boolean)
  const cats = areas.filter((a) => a in AREAS_WORKANA)
  const p = new URLSearchParams({ category: (cats.length ? cats : ['it-programming']).join(','), language: (lista.length ? lista : ['pt']).join(','), publication: '1d' })
  if (pagina > 1) p.set('page', String(pagina))
  return `${BASE}/jobs?${p}`
}

export const CABECALHOS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.6',
}

/** Tira as tags e transforma <br> e </p> em quebra de linha. */
export function limparHtml(html: unknown): string {
  if (html == null) return ''
  const s = String(html)
  if (!/[<&]/.test(s)) return s.trim()
  const comQuebras = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n')
  const texto = cheerio.load(`<div id="x">${comQuebras}</div>`)('#x').text()
  return texto
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** "1.000,50" → 1000.5, "1,000" → 1000, "45" → 45. */
function numero(s: string): number {
  let t = s.trim()
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else t = t.replace(/[.,](?=\d{3}(\D|$))/g, '')
  return Number(t)
}

export interface Orcamento {
  moeda: string | null
  min: number | null
  max: number | null
  porHora: boolean
}

/** Entende "USD 15 - 45 / hora", "Menos de USD 50", "Mais de R$ 3.000", "USD 250 - 500". */
export function lerOrcamento(texto: string | null | undefined): Orcamento {
  const t = (texto ?? '').replace(/ /g, ' ')
  const porHora = /\/\s*(hora|hour|h\b)|por hora|per hour/i.test(t)
  const moeda = /R\$|BRL/i.test(t) ? 'BRL' : /USD|US\$|U\$/i.test(t) ? 'USD' : /EUR|€/i.test(t) ? 'EUR' : null
  const valores = (t.match(/\d[\d.,]*/g) ?? []).map(numero).filter((n) => Number.isFinite(n))
  if (valores.length === 0) return { moeda, min: null, max: null, porHora }
  if (/menos de|less than|até|hasta|up to/i.test(t)) return { moeda, min: null, max: valores[0], porHora }
  if (/mais de|more than|más de|over/i.test(t)) return { moeda, min: valores[0], max: null, porHora }
  return { moeda, min: valores[0], max: valores[1] ?? valores[0], porHora }
}

function inteiro(v: unknown): number | null {
  if (typeof v === 'number') return v
  const m = limparHtml(v).match(/\d+/)
  return m ? Number(m[0]) : null
}

function slugDe(href: string | undefined | null): string | null {
  const m = href?.match(/\/job\/([^/?#"']+)/)
  return m ? m[1] : null
}

type Bruto = Record<string, unknown>

/** A lista corta títulos longos com "..."; o título inteiro costuma vir no atributo title. */
function tituloCompleto(html: string): string {
  const texto = limparHtml(html)
  const atributo = html.match(/title=["']([^"']+)["']/)?.[1]
  const inteiro = atributo ? limparHtml(atributo) : ''
  return inteiro.length > texto.replace(/\.{3}$|…$/, '').length ? inteiro : texto
}

/** Tira o "... Ver mais detalhes" que a lista põe no fim do resumo. */
function limparDescricao(texto: string): string {
  return texto.replace(/\s*(\.\.\.|…)?\s*(Ver mais detalhes|Ver más detalles|See more details)\s*$/i, '…').trim()
}

/** Converte um item do JSON que a página da Workana embute. */
function deItemJson(item: Bruto): VagaExtraida | null {
  const tituloHtml = String(item.title ?? item.name ?? '')
  const slug = (item.slug as string) || slugDe(tituloHtml) || slugDe(item.url as string)
  if (!slug) return null
  const orcamentoTexto = limparHtml(item.budget ?? item.price) || null
  const orc = lerOrcamento(orcamentoTexto)
  const skills = Array.isArray(item.skills) ? item.skills : []
  return {
    slug,
    titulo: tituloCompleto(tituloHtml) || slug,
    descricao: limparDescricao(limparHtml(item.description ?? item.descriptionText ?? '')),
    url: `${BASE}/job/${slug}`,
    orcamentoTexto,
    orcamentoMin: orc.min,
    orcamentoMax: orc.max,
    moeda: orc.moeda,
    porHora: Boolean(item.isHourly) || orc.porHora,
    habilidades: skills
      .map((s) => limparHtml(typeof s === 'string' ? s : ((s as Bruto).anchorText ?? (s as Bruto).title ?? (s as Bruto).name)))
      .filter(Boolean),
    pais: limparHtml(item.country ?? item.countryName) || null,
    cliente: limparHtml(item.authorName ?? item.author) || null,
    propostas: inteiro(item.totalBids ?? item.bids),
    publicadaTexto: limparHtml(item.postedDate ?? item.publishedDate) || null,
    urgente: Boolean(item.isUrgent),
    pagamentoVerificado:
      item.hasVerifiedPaymentMethod != null ? Boolean(item.hasVerifiedPaymentMethod)
      : item.paymentVerified != null ? Boolean(item.paymentVerified) : null,
  }
}

/** Acha a lista de vagas dentro do JSON, esteja ela em results, results.results ou na raiz. */
function listaDoJson(dado: unknown): Bruto[] {
  if (Array.isArray(dado)) return dado as Bruto[]
  if (dado && typeof dado === 'object') {
    const o = dado as Bruto
    for (const chave of ['results', 'projects', 'data', 'items']) {
      if (chave in o) {
        const achado = listaDoJson(o[chave])
        if (achado.length) return achado
      }
    }
  }
  return []
}

function deJson(dado: unknown): VagaExtraida[] {
  return listaDoJson(dado).map(deItemJson).filter((v): v is VagaExtraida => v !== null)
}

/** A lista corta o título com "..."; o texto inteiro fica no atributo title do span dentro do link. */
function tituloDoCartao($: cheerio.CheerioAPI, link: cheerio.Cheerio<any>): string {
  const visivel = link.text().replace(/\s+/g, ' ').trim()
  const atributos = [link.attr('title'), ...link.find('[title]').map((_, x) => $(x).attr('title')).get()]
  const inteiro = atributos.map((a) => (a ?? '').replace(/\s+/g, ' ').trim()).sort((a, b) => b.length - a.length)[0] ?? ''
  return inteiro.length > visivel.replace(/\s*(\.{3}|…)$/, '').length ? inteiro : visivel
}

/** Plano C: lê os cartões de vaga direto do HTML. */
function deCartoes($: cheerio.CheerioAPI): VagaExtraida[] {
  const vagas: VagaExtraida[] = []
  $('.project-item').each((_, el) => {
    const c = $(el)
    const link = c.find('.project-title a, h2 a, h3 a').first()
    const slug = slugDe(link.attr('href'))
    if (!slug) return
    const orcamentoTexto = c.find('.budget, .values').first().text().replace(/\s+/g, ' ').trim() || null
    const orc = lerOrcamento(orcamentoTexto)
    vagas.push({
      slug,
      titulo: tituloDoCartao($, link),
      descricao: limparDescricao(limparHtml(c.find('.html-desc, .project-details p, .project-details').first().html() ?? '')),
      url: `${BASE}/job/${slug}`,
      orcamentoTexto,
      orcamentoMin: orc.min,
      orcamentoMax: orc.max,
      moeda: orc.moeda,
      porHora: orc.porHora,
      habilidades: c.find('.skills a, .skill').map((_, s) => $(s).text().trim()).get().filter(Boolean),
      pais: c.find('.country-name').first().text().trim() || null,
      cliente: c.find('.author-info a, .user-name').first().text().trim() || null,
      propostas: inteiro(c.find('.bids').first().text()),
      publicadaTexto: c.find('.date').first().text().trim() || null,
      urgente: c.find('.label-urgent, .urgent').length > 0,
      pagamentoVerificado: c.find('.payment-verified').length > 0 ? true : null,
    })
  })
  return vagas
}

export type Fonte = 'json' | 'atributo' | 'cartoes' | 'nada'

/** Lê as vagas de uma resposta da Workana, seja JSON, JSON embutido num atributo ou HTML puro. */
export function extrairVagas(corpo: string): { vagas: VagaExtraida[]; fonte: Fonte } {
  const inicio = corpo.trimStart()
  if (inicio.startsWith('{') || inicio.startsWith('[')) {
    try {
      const vagas = deJson(JSON.parse(inicio))
      if (vagas.length) return { vagas, fonte: 'json' }
    } catch {
      // não era JSON
    }
  }
  const $ = cheerio.load(corpo)
  for (const el of $('*').toArray()) {
    if (el.type !== 'tag') continue
    for (const [nome, valor] of Object.entries(el.attribs)) {
      if (!/result/i.test(nome) || (!valor.includes('"results"') && !valor.trimStart().startsWith('['))) continue
      try {
        const vagas = deJson(JSON.parse(valor))
        if (vagas.length) return { vagas, fonte: 'atributo' }
      } catch {
        // atributo não era JSON
      }
    }
  }
  const vagas = deCartoes($)
  return { vagas, fonte: vagas.length ? 'cartoes' : 'nada' }
}

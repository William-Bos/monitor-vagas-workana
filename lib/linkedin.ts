// Leitura das páginas PÚBLICAS de vagas do LinkedIn (as que aparecem sem login).
// Quem busca as páginas é a extensão, no Chrome do William, sem cookies; aqui só se lê o HTML.
import * as cheerio from 'cheerio'
import { normalizar } from './texto.js'
import type { BuscaLinkedin, Contrato, DetalheEmprego, EmpregoExtraido, Modalidade } from './tipos-emprego.js'

const BASE = 'https://www.linkedin.com'
const CODIGO_WT: Record<Modalidade, string> = { presencial: '1', remoto: '2', hibrido: '3' }

/**
 * O LinkedIn ignora o local escrito ("Brasil") na busca sem login e devolve vagas dos EUA: precisa do geoId.
 * Locais conhecidos viram geoId; outro texto vai como location mesmo.
 */
const GEO_IDS: Record<string, string> = {
  brasil: '106057199',
  brazil: '106057199',
  'america latina': '104514572',
  'latin america': '104514572',
  latam: '104514572',
  worldwide: '92000000',
  mundo: '92000000',
  global: '92000000',
}
export const geoIdDe = (local: string) => GEO_IDS[normalizar(local).replace(/\s+/g, ' ').trim()] ?? null

/** Página de resultados da busca pública (só as últimas 24 h, mais recentes primeiro). */
export function urlBusca(b: BuscaLinkedin, inicio = 0): string {
  const p = new URLSearchParams({ keywords: b.termo, f_TPR: 'r86400', sortBy: 'DD', start: String(inicio) })
  const geo = geoIdDe(b.local)
  if (geo) p.set('geoId', geo)
  else p.set('location', b.local)
  if (b.modalidades.length) p.set('f_WT', b.modalidades.map((m) => CODIGO_WT[m]).join(','))
  return `${BASE}/jobs-guest/jobs/api/seeMoreJobPostings/search?${p}`
}

export const urlDetalhe = (codigo: string) => `${BASE}/jobs-guest/jobs/api/jobPosting/${codigo.replace(/^linkedin:/, '')}`
export const urlVaga = (codigo: string) => `${BASE}/jobs/view/${codigo.replace(/^linkedin:/, '')}`

const limpo = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim()

/** Página de login/bloqueio no lugar dos resultados. */
export function ehBloqueio(html: string): boolean {
  return /authwall|<title>[^<]*(sign in|entrar|security verification|verificação de segurança)/i.test(html.slice(0, 20000))
}

/** Lê os cartões da busca. Aceita a lista solta (API de convidado) ou a página inteira. */
export function extrairEmpregos(html: string, busca?: BuscaLinkedin): EmpregoExtraido[] {
  const $ = cheerio.load(html)
  const vistos = new Set<string>()
  const lista: EmpregoExtraido[] = []
  const modalidadeDaBusca = busca?.modalidades.length === 1 ? busca.modalidades[0] : null
  $('[data-entity-urn*="jobPosting:"], .base-search-card, .job-search-card').each((_, el) => {
    const c = $(el)
    const urn = c.attr('data-entity-urn') ?? c.find('[data-entity-urn]').attr('data-entity-urn') ?? ''
    const link = c.find('a.base-card__full-link, a[href*="/jobs/view/"]').first().attr('href') ?? ''
    const id = urn.match(/jobPosting:(\d+)/)?.[1] ?? link.match(/\/jobs\/view\/(?:[^/?]*-)?(\d{6,})/)?.[1]
    if (!id || vistos.has(id)) return
    const titulo = limpo(c.find('.base-search-card__title').first().text()) || limpo(c.find('.sr-only').first().text())
    if (!titulo) return
    vistos.add(id)
    const local = limpo(c.find('.job-search-card__location').first().text()) || null
    const tempo = c.find('time').first()
    lista.push({
      codigo: `linkedin:${id}`,
      titulo,
      empresa: limpo(c.find('.base-search-card__subtitle').first().text()) || null,
      local,
      modalidade: modalidadeDaBusca ?? modalidadePorTexto(local ?? ''),
      salarioTexto: limpo(c.find('.job-search-card__salary-info').first().text()) || null,
      url: urlVaga(id),
      simplificada: /candidatura simplificada|easy apply/i.test(c.text()),
      publicadaData: tempo.attr('datetime') ?? null,
      publicadaTexto: limpo(tempo.text()) || null,
    })
  })
  return lista
}

function modalidadePorTexto(t: string): Modalidade | null {
  const n = normalizar(t)
  if (/\b(remoto|remote|home ?office|100% remoto)\b/.test(n)) return 'remoto'
  if (/\b(hibrido|hybrid)\b/.test(n)) return 'hibrido'
  if (/\b(presencial|on-?site)\b/.test(n)) return 'presencial'
  return null
}

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi
const EMAIL_IGNORAR = /(linkedin\.com|example\.|exemplo\.|sentry|wixpress|noreply|no-reply|\.png$|\.jpg$)/i

/** E-mails citados no texto da vaga ("envie seu currículo para rh@empresa.com"). */
export function acharEmails(texto: string): string[] {
  const achados = (texto.match(EMAIL) ?? []).map((e) => e.toLowerCase().replace(/\.$/, ''))
  return [...new Set(achados.filter((e) => !EMAIL_IGNORAR.test(e)))]
}

/** Texto em HTML → texto com quebras de linha. */
function textoDe(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d|ul|ol)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .trim()
}

/** Página da vaga (API de convidado ou página pública): descrição, nível, tipo e onde se candidatar. */
export function extrairDetalhe(html: string): DetalheEmprego | null {
  const $ = cheerio.load(html)
  const bloco = $('.show-more-less-html__markup, .description__text').first()
  const descricao = bloco.length ? textoDe(bloco.html() ?? '') : ''
  if (!descricao) return null
  const criterios = new Map<string, string>()
  $('.description__job-criteria-item').each((_, el) => {
    criterios.set(normalizar(limpo($(el).find('.description__job-criteria-subheader').text())), limpo($(el).find('.description__job-criteria-text').text()))
  })
  const achar = (...nomes: string[]) => nomes.map((n) => criterios.get(n)).find(Boolean) ?? null

  // Candidatura no site da empresa: o link vem num comentário dentro de <code id="applyUrl">.
  let candidaturaUrl: string | null = null
  const bruto = $('code#applyUrl').html() ?? ''
  const dentro = bruto.match(/"(https?:[^"]+)"/)?.[1]
  if (dentro) {
    try {
      const u = new URL(dentro.replace(/&amp;/g, '&'))
      candidaturaUrl = u.searchParams.get('url') ?? u.toString()
    } catch {
      candidaturaUrl = null
    }
  }
  const simplificada = !candidaturaUrl && /candidatura simplificada|easy apply/i.test($.root().text())
  return {
    descricao: descricao.slice(0, 20000),
    nivel: achar('nivel de experiencia', 'seniority level'),
    tipoEmprego: achar('tipo de emprego', 'employment type'),
    candidaturaUrl,
    simplificada,
    emails: acharEmails(descricao),
  }
}

/** PJ, CLT, freela... pelo que está escrito no título, na descrição e no "Tipo de emprego". */
export function detectarContrato(titulo: string, descricao: string, tipoEmprego?: string | null): Contrato | null {
  const t = normalizar(`${titulo}\n${descricao}`)
  const pj = /\b(pj|pessoa juridica|contrato pj|modelo pj|cnpj)\b/.test(t)
  const clt = /\b(clt|carteira assinada|efetivo)\b/.test(t)
  if (pj && clt) return 'pj_ou_clt'
  if (pj) return 'pj'
  if (clt) return 'clt'
  if (/\b(freela|freelancer|freelance|por projeto)\b/.test(t)) return 'freela'
  if (/\b(estagio|estagiari[oa]|internship)\b/.test(t)) return 'estagio'
  const tipo = normalizar(tipoEmprego ?? '')
  if (/estagio|internship/.test(tipo)) return 'estagio'
  if (/contrato|contract|freelance|temporario/.test(tipo)) return 'pj'
  return null
}

/** Data de publicação: a do atributo datetime (só o dia) refinada pelo texto relativo. */
export function dataPublicacao(e: Pick<EmpregoExtraido, 'publicadaData' | 'publicadaTexto'>, relativa: Date | null, agora = new Date()): Date {
  if (relativa) return relativa
  if (e.publicadaData && /^\d{4}-\d{2}-\d{2}$/.test(e.publicadaData)) {
    const d = new Date(`${e.publicadaData}T12:00:00-03:00`)
    return d.getTime() > agora.getTime() ? agora : d
  }
  return agora
}

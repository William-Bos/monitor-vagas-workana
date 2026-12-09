import * as cheerio from 'cheerio'
import { db } from './db.js'
import { limparHtml } from './workana.js'

/**
 * Descrição completa. A lista da Workana só mostra o começo do texto; a extensão abre a página
 * da vaga (uma por vez, com calma) e manda o HTML para cá.
 */

const MAX_TENTATIVAS = 2

/** Próxima vaga cuja página a extensão deve abrir: primeiro as que você pediu, depois as novas que combinam. */
export async function proximoDetalhe(): Promise<{ id: number; url: string } | null> {
  const [l] = await db()`
    select id, url from vaga
    where not descricao_completa and detalhe_tentativas < ${MAX_TENTATIVAS} and status <> 'descartada'
      and (detalhe_pedido_em is not null or encontrada_em > now() - interval '12 hours')
    order by detalhe_pedido_em desc nulls last, encontrada_em desc
    limit 1`
  if (!l) return null
  await db()`update vaga set detalhe_tentativas = detalhe_tentativas + 1 where id = ${l.id}`
  return { id: Number(l.id), url: l.url as string }
}

export async function pedirDetalhe(id: number): Promise<boolean> {
  const r = await db()`update vaga set detalhe_pedido_em = now(), detalhe_tentativas = 0 where id = ${id} and not descricao_completa`
  return r.count > 0
}

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').toLowerCase()

/**
 * Acha a descrição na página da vaga. Primeiro o JSON-LD (JobPosting), depois blocos conhecidos.
 * O resumo que já temos serve de âncora: o texto escolhido precisa começar igual a ele.
 */
export function extrairDescricao(html: string, resumo: string): string | null {
  const $ = cheerio.load(html)
  const candidatos: string[] = []

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const dados = JSON.parse($(el).text())
      for (const d of Array.isArray(dados) ? dados : [dados]) {
        if (d && typeof d.description === 'string') candidatos.push(limparHtml(d.description))
      }
    } catch {
      /* ignora JSON quebrado */
    }
  })
  for (const sel of ['.html-desc', '.expander', '.specification', '[itemprop="description"]', '.project-details', '#projectDescription', '.job-description']) {
    $(sel).each((_, el) => {
      candidatos.push(limparHtml($(el).html() ?? ''))
    })
  }
  const ancora = sem(resumo.replace(/…$/, '')).slice(0, 60)
  const tamanhoMinimo = resumo.replace(/…$/, '').length
  const escolher = (lista: string[]) =>
    lista
      .map((c) => c.replace(/\s*(Ver menos|Ver mais|Ver más|See more|See less)\s*$/i, '').trim())
      .filter((c) => c.length >= tamanhoMinimo && c.length > 0 && (ancora.length < 20 || sem(c).includes(ancora)))
      // o menor bloco que ainda contém o resumo inteiro (os maiores trazem menus e rodapé)
      .sort((a, b) => a.length - b.length)[0] ?? null

  const conhecido = escolher(candidatos)
  if (conhecido || ancora.length < 20) return conhecido

  // Plano B: qualquer bloco (div/section/article) cujo texto contenha o começo do resumo.
  const porAncora: string[] = []
  $('div, section, article').each((_, el) => {
    const t = $(el).text()
    if (t.length < 20000 && sem(t).includes(ancora)) porAncora.push(limparHtml($(el).html() ?? ''))
  })
  return escolher(porAncora)
}

/** Guarda a página da vaga para diagnóstico e grava a descrição completa, se achou. */
export async function receberDetalhe(id: number, html: string): Promise<{ ok: boolean; motivo?: string }> {
  const sql = db()
  await sql`insert into configuracao (chave, valor) values ('ultima_pagina_vaga', ${sql.json({ em: new Date().toISOString(), id, html: html.slice(0, 1_500_000) })})
            on conflict (chave) do update set valor = excluded.valor`
  const [v] = await sql`select descricao from vaga where id = ${id}`
  if (!v) return { ok: false, motivo: 'vaga não encontrada' }
  const descricao = extrairDescricao(html, v.descricao as string)
  if (!descricao) return { ok: false, motivo: 'descrição não encontrada na página' }
  await sql.begin(async (tx) => {
    await tx`update vaga set descricao = ${descricao.slice(0, 20000)}, descricao_completa = true, detalhe_pedido_em = null, atualizada_em = now() where id = ${id}`
    // a tradução antiga era só do resumo: apaga para traduzir de novo o texto inteiro
    await tx`delete from vaga_traducao where vaga_id = ${id}`
  })
  return { ok: true }
}

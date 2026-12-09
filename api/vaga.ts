import { detectarIdioma } from '../lib/idioma.js'
import { corpoJson, erro, json, protegido } from '../lib/http.js'
import { obterFiltros } from '../lib/config.js'
import { mudarStatus, obterVaga, voltarStatus } from '../lib/vagas.js'
import { montarPrompt } from '../lib/prompt.js'
import { STATUS, type Status } from '../lib/tipos.js'
import { salvarTraducao } from '../lib/analise.js'
import { traduzirParaPortugues } from '../lib/traduzir.js'
import { pedirDetalhe } from '../lib/detalhe.js'
import { obterProposta, pedirOutraVersao } from '../lib/proposta.js'

function idDe(req: Request): number | null {
  const id = Number(new URL(req.url).searchParams.get('id'))
  return Number.isInteger(id) && id > 0 ? id : null
}

export const GET = protegido(async (req) => {
  const id = idDe(req)
  if (!id) return erro('id inválido', 400)
  const filtros = await obterFiltros()
  const vaga = await obterVaga(id, filtros)
  if (!vaga) return erro('Vaga não encontrada', 404)
  return json({ vaga, prompt: montarPrompt(vaga, filtros.perfil, filtros), proposta: await obterProposta(id) })
})

/** { status } leva um passo para a frente; { voltar: true } desfaz o último passo. */
export const PATCH = protegido(async (req) => {
  const id = idDe(req)
  const corpo = await corpoJson<{ status?: string; valor?: number; voltar?: boolean; detalhe?: boolean; outraVersao?: string }>(req)
  if (!id || !corpo) return erro('Dados inválidos', 400)
  if (typeof corpo.outraVersao === 'string') return json({ ok: await pedirOutraVersao(id, corpo.outraVersao) })
  if (corpo.detalhe === true) return json({ ok: await pedirDetalhe(id) })
  let r
  if (corpo.voltar === true) r = await voltarStatus(id)
  else if (corpo.status === 'aprovada') {
    if (typeof corpo.valor !== 'number' || !Number.isFinite(corpo.valor) || corpo.valor < 0) return erro('Diga quanto você ganhou', 400)
    r = await mudarStatus(id, 'aprovada', corpo.valor)
  } else if (STATUS.includes(corpo.status as Status)) r = await mudarStatus(id, corpo.status as Status)
  else return erro('Dados inválidos', 400)
  if (!r.ok) return r.motivo === 'nao_encontrada' ? erro('Vaga não encontrada', 404) : erro('Essa mudança não faz parte do fluxo', 409)
  return json({ ok: true, status: r.status })
})

/** Botão Traduzir: traduz título e descrição para o português e guarda (as próximas aberturas já vêm traduzidas). */
export const POST = protegido(async (req) => {
  const id = idDe(req)
  if (!id) return erro('id inválido', 400)
  const vaga = await obterVaga(id, await obterFiltros())
  if (!vaga) return erro('Vaga não encontrada', 404)
  if (vaga.traducao) return json({ traducao: vaga.traducao })
  // Tradução feita no navegador (quando os tradutores grátis bloqueiam o IP do servidor): só guarda.
  const b = await corpoJson<{ titulo?: unknown; descricao?: unknown }>(req)
  if (b && typeof b.titulo === 'string' && typeof b.descricao === 'string' && b.titulo.trim()) {
    const idioma = detectarIdioma(`${vaga.titulo}\n${vaga.descricao ?? ''}`)
    await salvarTraducao(id, b.titulo, b.descricao, idioma)
    return json({ traducao: { idiomaOriginal: idioma, titulo: b.titulo, descricao: b.descricao } })
  }
  let r
  try {
    r = await traduzirParaPortugues(vaga.titulo, vaga.descricao ?? '')
  } catch (e) {
    console.warn('Tradução falhou:', e)
    return erro('O tradutor não respondeu agora. Tente de novo em instantes.', 502)
  }
  if (r === 'ja_em_portugues') return erro('Essa vaga já está em português.', 422)
  await salvarTraducao(id, r.titulo, r.descricao, r.idioma)
  return json({ traducao: { idiomaOriginal: r.idioma, titulo: r.titulo, descricao: r.descricao } })
})

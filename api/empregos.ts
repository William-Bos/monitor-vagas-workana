import { corpoJson, erro, json, protegido } from '../lib/http.js'
import {
  contarEmpregosPorStatus, listarEmpregos, salvarTraducaoEmprego, mudarStatusEmprego, obterEmprego, obterFiltrosEmprego, pedirDetalheEmprego, situacaoEmpregos, voltarEmprego,
} from '../lib/empregos.js'
import { marcarRespostasVistas } from '../lib/candidaturas.js'
import { traduzirParaPortugues } from '../lib/traduzir.js'
import { STATUS_EMPREGO, type StatusEmprego } from '../lib/tipos-emprego.js'

function idDe(req: Request): number | null {
  const id = Number(new URL(req.url).searchParams.get('id'))
  return Number.isInteger(id) && id > 0 ? id : null
}

/** ?status=nova lista uma aba; ?id=5 abre uma vaga (e marca as respostas dela como vistas). */
export const GET = protegido(async (req) => {
  const filtros = await obterFiltrosEmprego()
  const id = idDe(req)
  if (id) {
    const emprego = await obterEmprego(id, filtros)
    if (!emprego) return erro('Vaga não encontrada', 404)
    await marcarRespostasVistas(id)
    return json({ emprego })
  }
  const pedido = new URL(req.url).searchParams.get('status') as StatusEmprego
  const status = STATUS_EMPREGO.includes(pedido) ? pedido : 'nova'
  const [empregos, contagem, situacao] = await Promise.all([listarEmpregos(filtros, status), contarEmpregosPorStatus(), situacaoEmpregos()])
  return json({ empregos, contagem, situacao })
})

/** { status } leva um passo para a frente; { voltar: true } desfaz; { detalhe: true } pede a página da vaga. */
export const PATCH = protegido(async (req) => {
  const id = idDe(req)
  const corpo = await corpoJson<{ status?: string; voltar?: boolean; detalhe?: boolean }>(req)
  if (!id || !corpo) return erro('Dados inválidos', 400)
  if (corpo.detalhe === true) return json({ ok: await pedirDetalheEmprego(id) })
  let r
  if (corpo.voltar === true) r = await voltarEmprego(id)
  else if (STATUS_EMPREGO.includes(corpo.status as StatusEmprego)) r = await mudarStatusEmprego(id, corpo.status as StatusEmprego)
  else return erro('Dados inválidos', 400)
  if (r.ok) return json(r)
  if (r.motivo === 'nao_encontrada') return erro('Vaga não encontrada', 404)
  if (r.motivo === 'ja_enviada') return erro('O currículo já foi enviado por e-mail, não dá para desfazer.', 409)
  return erro('Essa mudança não faz parte do fluxo', 409)
})

/** Botão Traduzir: título e descrição para o português (as próximas aberturas já vêm traduzidas). */
export const POST = protegido(async (req) => {
  const id = idDe(req)
  if (!id) return erro('id inválido', 400)
  const e = await obterEmprego(id, await obterFiltrosEmprego())
  if (!e) return erro('Vaga não encontrada', 404)
  if (e.traducao) return json({ traducao: e.traducao })
  // Tradução feita no navegador (quando os tradutores grátis bloqueiam o IP do servidor): só guarda.
  const b = await corpoJson<{ titulo?: unknown; descricao?: unknown }>(req)
  if (b && typeof b.titulo === 'string' && typeof b.descricao === 'string' && b.titulo.trim()) {
    await salvarTraducaoEmprego(id, b.titulo, b.descricao)
    return json({ traducao: { titulo: b.titulo, descricao: b.descricao } })
  }
  let r
  try {
    r = await traduzirParaPortugues(e.titulo, e.descricao)
  } catch (falha) {
    console.warn('Tradução falhou:', falha)
    return erro('O tradutor não respondeu agora. Tente de novo em instantes.', 502)
  }
  if (r === 'ja_em_portugues') return erro('Essa vaga já está em português.', 422)
  await salvarTraducaoEmprego(id, r.titulo, r.descricao)
  return json({ traducao: { titulo: r.titulo, descricao: r.descricao } })
})

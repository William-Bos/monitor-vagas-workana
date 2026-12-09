// Rota da extensão do Chrome. Autentica pela chave mostrada nos Ajustes do app.
import { timingSafeEqual, createHash } from 'node:crypto'
import { corpoJson, erro, json } from '../lib/http.js'
import { obterChaveExtensao, obterFiltros } from '../lib/config.js'
import { processarPagina, registrarFalha } from '../lib/processar.js'
import { urlLista } from '../lib/workana.js'
import { proximoDetalhe, receberDetalhe } from '../lib/detalhe.js'

const LIMITE_HTML = 4_000_000

async function autorizado(req: Request): Promise<boolean> {
  const recebida = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!recebida) return false
  const h = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(h(recebida), h(await obterChaveExtensao()))
}

function protegerExtensao(rota: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try {
      if (!(await autorizado(req))) return erro('Chave da extensão inválida', 401)
      return await rota(req)
    } catch (e) {
      console.error(e)
      return erro('Erro no servidor', 500)
    }
  }
}

/** Quais páginas a extensão deve abrir (uma por idioma escolhido nos filtros). */
export const GET = protegerExtensao(async (req) => {
  const filtros = await obterFiltros()
  return json({ urls: (filtros.idiomas.length ? filtros.idiomas : ['pt']).map((i) => urlLista(i, 1)), // só a extensão 1.1+ pede (?detalhe=1); a antiga não abre páginas de vaga e gastaria as tentativas à toa
    detalhe: new URL(req.url).searchParams.has('detalhe') ? await proximoDetalhe() : null })
})

export const POST = protegerExtensao(async (req) => {
  const corpo = await corpoJson<{ html?: string; erro?: string; detalheId?: number }>(req)
  if (corpo?.erro) {
    await registrarFalha(String(corpo.erro))
    return json({ ok: true })
  }
  if (typeof corpo?.html !== 'string' || corpo.html.length > LIMITE_HTML) return erro('HTML inválido', 400)
  if (Number.isInteger(corpo.detalheId)) return json(await receberDetalhe(corpo.detalheId!, corpo.html))
  return json(await processarPagina(corpo.html))
})

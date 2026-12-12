// Rota da extensão do Chrome. Autentica pela chave mostrada nos Ajustes do app.
import { corpoJson, erro, json } from '../lib/http.js'
import { protegidoPorChave } from '../lib/chave.js'
import { obterChaveExtensao, obterFiltros } from '../lib/config.js'
import { processarPagina, registrarFalha } from '../lib/processar.js'
import { urlLista } from '../lib/workana.js'
import { proximoDetalhe, receberDetalhe } from '../lib/detalhe.js'
import { RITMO, decidirOlhada, pausarOlhadas } from '../lib/ritmo.js'

const LIMITE_HTML = 4_000_000

const protegerExtensao = (rota: (req: Request) => Promise<Response>) => protegidoPorChave(obterChaveExtensao, 'da extensão', rota)

/** Qual página a extensão deve abrir: uma só, com todos os idiomas e áreas escolhidos nos filtros. Lista vazia = pule esta vez. */
export const GET = protegerExtensao(async (req) => {
  const vez = decidirOlhada()
  if (!vez.lista) return json({ urls: [], detalhe: null, intervalo: RITMO.intervalo })
  const filtros = await obterFiltros()
  return json({ urls: [urlLista(filtros.idiomas, 1, filtros.areas)], intervalo: RITMO.intervalo, // só a extensão 1.1+ pede (?detalhe=1); a antiga não abre páginas de vaga e gastaria as tentativas à toa
    detalhe: vez.detalhe && new URL(req.url).searchParams.has('detalhe') ? await proximoDetalhe() : null })
})

export const POST = protegerExtensao(async (req) => {
  const corpo = await corpoJson<{ html?: string; erro?: string; detalheId?: number; bloqueio?: number }>(req)
  if (typeof corpo?.bloqueio === 'number' && corpo.bloqueio > 0) pausarOlhadas(Math.min(corpo.bloqueio, 240))
  if (corpo?.erro) {
    await registrarFalha(String(corpo.erro))
    return json({ ok: true })
  }
  if (typeof corpo?.html !== 'string' || corpo.html.length > LIMITE_HTML) return erro('HTML inválido', 400)
  if (Number.isInteger(corpo.detalheId)) return json(await receberDetalhe(corpo.detalheId!, corpo.html))
  return json(await processarPagina(corpo.html))
})

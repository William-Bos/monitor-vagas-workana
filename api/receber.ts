// Rota da extensão do Chrome. Autentica pela chave mostrada nos Ajustes do app.
import { corpoJson, erro, json } from '../lib/http.js'
import { protegidoPorChave } from '../lib/chave.js'
import { obterChaveExtensao, obterFiltros } from '../lib/config.js'
import { processarPagina, registrarFalha } from '../lib/processar.js'
import { urlLista } from '../lib/workana.js'
import { proximoDetalhe, receberDetalhe } from '../lib/detalhe.js'

const LIMITE_HTML = 4_000_000

const protegerExtensao = (rota: (req: Request) => Promise<Response>) => protegidoPorChave(obterChaveExtensao, 'da extensão', rota)

/**
 * Ritmo da Workana, somando os 2 PCs: no máximo 1 olhada da lista a cada RITMO.listaMin e 1 página de
 * vaga a cada RITMO.detalheMin. Cada PC pergunta a cada 2-4 min; se o outro acabou de olhar, este pula.
 * Depois de um bloqueio de IP, ninguém olha até passar a espera.
 */
export const RITMO = { listaMin: 2.5, detalheMin: 8, intervalo: { min: 2, max: 4 } }
const pc = { ultimaLista: 0, ultimoDetalhe: 0, pausaAte: 0 }

export function decidirOlhada(agora = Date.now()): { lista: boolean; detalhe: boolean } {
  if (agora < pc.pausaAte || agora - pc.ultimaLista < RITMO.listaMin * 60_000) return { lista: false, detalhe: false }
  pc.ultimaLista = agora
  const detalhe = agora - pc.ultimoDetalhe >= RITMO.detalheMin * 60_000
  if (detalhe) pc.ultimoDetalhe = agora
  return { lista: true, detalhe }
}

export function pausarOlhadas(minutos: number, agora = Date.now()) {
  pc.pausaAte = Math.max(pc.pausaAte, agora + minutos * 60_000)
}

/** Qual página a extensão deve abrir: uma só, com todos os idiomas escolhidos nos filtros. Lista vazia = pule esta vez. */
export const GET = protegerExtensao(async (req) => {
  const vez = decidirOlhada()
  if (!vez.lista) return json({ urls: [], detalhe: null, intervalo: RITMO.intervalo })
  const filtros = await obterFiltros()
  return json({ urls: [urlLista(filtros.idiomas, 1)], intervalo: RITMO.intervalo, // só a extensão 1.1+ pede (?detalhe=1); a antiga não abre páginas de vaga e gastaria as tentativas à toa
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

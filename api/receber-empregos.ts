// Rota da extensão para o LinkedIn: diz o que buscar e recebe as páginas (mesma chave da extensão).
import { corpoJson, erro, json } from '../lib/http.js'
import { protegidoPorChave } from '../lib/chave.js'
import { obterChaveExtensao } from '../lib/config.js'
import { proximaLeitura, receberBusca, receberDetalheEmprego } from '../lib/empregos.js'
import { db } from '../lib/db.js'

const LIMITE_HTML = 3_000_000
const proteger = (rota: (req: Request) => Promise<Response>) => protegidoPorChave(obterChaveExtensao, 'da extensão', rota)

/** { leitura: null } = leitura do LinkedIn desligada nos Ajustes. */
export const GET = proteger(async () => json({ leitura: await proximaLeitura() }))

export const POST = proteger(async (req) => {
  const corpo = await corpoJson<{ html?: string; indice?: number; detalheId?: number; erro?: string }>(req)
  if (corpo?.erro) {
    await db()`insert into execucao_linkedin (erro) values (${String(corpo.erro).slice(0, 500)})`
    return json({ ok: true })
  }
  if (typeof corpo?.html !== 'string' || corpo.html.length > LIMITE_HTML) return erro('HTML inválido', 400)
  if (Number.isInteger(corpo.detalheId)) return json(await receberDetalheEmprego(corpo.detalheId!, corpo.html))
  return json(await receberBusca(corpo.html, Number.isInteger(corpo.indice) ? corpo.indice! : null))
})

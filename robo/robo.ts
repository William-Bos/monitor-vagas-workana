import { CABECALHOS, extrairVagas, urlLista, type Fonte } from '../lib/workana.js'
import { avaliar } from '../lib/filtros.js'
import { obterFiltros } from '../lib/config.js'
import { avisarTodos, type Enviar } from '../lib/push.js'
import { inserirNovas, iniciarExecucao, marcarNotificadas, terminarExecucao, totalDeVagas } from '../lib/vagas.js'
import type { Filtros, VagaExtraida } from '../lib/tipos.js'

export const PAGINAS_POR_IDIOMA = 2
const AVISOS_SEPARADOS_ATE = 3

export type Buscar = (url: string, cabecalhos: Record<string, string>) => Promise<{ status: number; corpo: string }>

/** Falha de rede vira status 0, para o robô seguir e registrar o motivo. */
export const buscarDeVerdade: Buscar = async (url, cabecalhos) => {
  try {
    const r = await fetch(url, { headers: cabecalhos, signal: AbortSignal.timeout(30_000) })
    return { status: r.status, corpo: await r.text() }
  } catch (e) {
    return { status: 0, corpo: `falha de rede: ${(e as Error).message}` }
  }
}

export interface Leitura {
  url: string
  status: number
  fonte: Fonte
  vagas: number
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Lê as primeiras páginas da lista pública, com uma pausa entre elas para não pesar no site. */
export async function coletar(buscar: Buscar, filtros: Filtros, pausaMs = 2000) {
  const porSlug = new Map<string, VagaExtraida>()
  const leituras: Leitura[] = []
  let primeira = true
  for (const idioma of filtros.idiomas.length ? filtros.idiomas : ['pt']) {
    for (let pagina = 1; pagina <= PAGINAS_POR_IDIOMA; pagina++) {
      if (!primeira) await esperar(pausaMs)
      primeira = false
      const url = urlLista(idioma, pagina)
      let r = await buscar(url, CABECALHOS)
      let lido = r.status === 200 ? extrairVagas(r.corpo) : { vagas: [], fonte: 'nada' as Fonte }
      if (r.status === 200 && lido.vagas.length === 0) {
        // algumas páginas da Workana respondem JSON quando o pedido parece vir do próprio site
        await esperar(pausaMs)
        r = await buscar(url, { ...CABECALHOS, Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' })
        lido = r.status === 200 ? extrairVagas(r.corpo) : lido
      }
      leituras.push({ url, status: r.status, fonte: lido.fonte, vagas: lido.vagas.length })
      for (const v of lido.vagas) if (!porSlug.has(v.slug)) porSlug.set(v.slug, v)
      if (lido.vagas.length === 0) break
    }
  }
  return { vagas: [...porSlug.values()], leituras }
}

export interface Resultado {
  encontradas: number
  novas: number
  notificadas: number
  primeiraVez: boolean
  leituras: Leitura[]
}

export async function rodarRobo(opcoes: { buscar?: Buscar; enviar?: Enviar; pausaMs?: number } = {}): Promise<Resultado> {
  const execucao = await iniciarExecucao()
  let encontradas = 0
  let novas: (VagaExtraida & { id: number })[] = []
  let notificadas = 0
  try {
    const filtros = await obterFiltros()
    const { vagas, leituras } = await coletar(opcoes.buscar ?? buscarDeVerdade, filtros, opcoes.pausaMs)
    encontradas = vagas.length
    if (vagas.length === 0) {
      const resumo = leituras.map((l) => `${l.status}`).join(', ')
      throw new Error(`Nenhuma vaga lida (respostas: ${resumo}). A Workana pode ter mudado a página ou barrado o robô.`)
    }

    // Na primeira vez só guarda o que já existe, para não disparar dezenas de avisos de vagas antigas.
    const primeiraVez = (await totalDeVagas()) === 0
    novas = await inserirNovas(vagas, primeiraVez)

    if (!primeiraVez) {
      const combinam = novas
        .map((v) => ({ v, a: avaliar(v, filtros) }))
        .filter((x) => x.a.combina)
      if (combinam.length > 0 && combinam.length <= AVISOS_SEPARADOS_ATE) {
        for (const { v, a } of combinam) {
          notificadas += await avisarTodos(
            {
              titulo: v.titulo,
              corpo: [v.orcamentoTexto, a.palavras.slice(0, 3).join(', ')].filter(Boolean).join(' · '),
              url: `/vaga/${v.id}`,
              tag: `vaga-${v.id}`,
            },
            opcoes.enviar,
          )
        }
      } else if (combinam.length > AVISOS_SEPARADOS_ATE) {
        notificadas += await avisarTodos(
          {
            titulo: `${combinam.length} vagas novas que combinam com você`,
            corpo: combinam.slice(0, 3).map((x) => x.v.titulo).join(' · '),
            url: '/',
            tag: 'varias',
          },
          opcoes.enviar,
        )
      }
      await marcarNotificadas(novas.map((v) => v.id))
    }

    await terminarExecucao(execucao, { encontradas, novas: novas.length, notificadas, erro: null })
    return { encontradas, novas: novas.length, notificadas, primeiraVez, leituras }
  } catch (e) {
    await terminarExecucao(execucao, { encontradas, novas: novas.length, notificadas, erro: (e as Error).message })
    throw e
  }
}

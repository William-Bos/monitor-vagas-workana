import { avaliar } from './filtros.js'
import { estimarPublicacao } from './texto.js'
import { db } from './db.js'
import { obterFiltros } from './config.js'
import { avisarTodos, type Enviar } from './push.js'
import { extrairVagas, type Fonte } from './workana.js'
import { completarTextos, inserirNovas, iniciarExecucao, marcarNotificadas, terminarExecucao, totalDeVagas } from './vagas.js'
import type { VagaExtraida } from './tipos.js'

const AVISOS_SEPARADOS_ATE = 3
const MAX_IDADE_AVISO = 2 * 60 * 60_000

export interface Resultado {
  encontradas: number
  novas: number
  notificadas: number
  primeiraVez: boolean
  fonte: Fonte
  erro: string | null
}

/** Tela de verificação do Cloudflare ou parecida. */
export function ehVerificacao(html: string): boolean {
  // Só o título: páginas normais também carregam scripts do Cloudflare (challenge-platform)
  return /<title>\s*(just a moment|um momento|attention required)/i.test(html)
}

/** Gravar 1,5 MB a cada minuto (e em 2 PCs) pesava no banco: guarda no máximo a cada 15 min, ou sempre que der erro. */
const INTERVALO_DIAGNOSTICO = 15 * 60_000
let ultimoDiagnostico = 0

/** Guarda a última página recebida, para ajustar o leitor (veja /api/diagnostico). */
async function guardarParaDiagnostico(html: string, sempre = false) {
  if (!sempre && Date.now() - ultimoDiagnostico < INTERVALO_DIAGNOSTICO) return
  ultimoDiagnostico = Date.now()
  const sql = db()
  const valor = { em: new Date().toISOString(), html: html.slice(0, 1_500_000) }
  await sql`insert into configuracao (chave, valor) values ('ultima_pagina', ${sql.json(valor)})
            on conflict (chave) do update set valor = excluded.valor`
}

export async function registrarFalha(erro: string): Promise<void> {
  const id = await iniciarExecucao()
  await terminarExecucao(id, { encontradas: 0, novas: 0, notificadas: 0, erro: erro.slice(0, 500) })
}

/**
 * Recebe o HTML da lista de vagas (que a extensão leu no seu Chrome), guarda as novas
 * e avisa no celular as que combinam com os filtros.
 */
export async function processarPagina(html: string, opcoes: { enviar?: Enviar } = {}): Promise<Resultado> {
  const execucao = await iniciarExecucao()
  let encontradas = 0
  let novas: (VagaExtraida & { id: number })[] = []
  let notificadas = 0
  let fonte: Fonte = 'nada'
  try {
    if (ehVerificacao(html)) {
      await guardarParaDiagnostico(html, true)
      throw new Error('A Workana pediu verificação. A extensão parou; abra a aba e resolva você mesmo.')
    }
    const lido = extrairVagas(html)
    fonte = lido.fonte
    encontradas = lido.vagas.length
    await guardarParaDiagnostico(html, encontradas === 0)
    if (encontradas === 0) throw new Error('Nenhuma vaga lida na página. A Workana pode ter mudado o layout.')

    // Na primeira vez só guarda o que já existe, para não disparar dezenas de avisos de vagas antigas.
    const primeiraVez = (await totalDeVagas()) === 0
    novas = await inserirNovas(lido.vagas, primeiraVez)
    await completarTextos(lido.vagas)

    if (!primeiraVez && novas.length) {
      const filtros = await obterFiltros()
      // A lista da Workana não vem por data: às vezes surge uma vaga que já tem horas. Essa não vira aviso.
      const recente = (v: VagaExtraida) => {
        const p = estimarPublicacao(v.publicadaTexto)
        return !p || Date.now() - p.getTime() <= MAX_IDADE_AVISO
      }
      const combinam = novas.filter(recente).map((v) => ({ v, a: avaliar(v, filtros) })).filter((x) => x.a.combina)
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
    return { encontradas, novas: novas.length, notificadas, primeiraVez, fonte, erro: null }
  } catch (e) {
    const erro = (e as Error).message
    await terminarExecucao(execucao, { encontradas, novas: novas.length, notificadas, erro })
    return { encontradas, novas: novas.length, notificadas, primeiraVez: false, fonte, erro }
  }
}

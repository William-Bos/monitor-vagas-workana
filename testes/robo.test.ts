import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, fecharDb } from '../lib/db.js'
import { salvarInscricao } from '../lib/push.js'
import { rodarRobo, type Buscar } from '../robo/robo.js'
import { ITENS } from './exemplos.js'
import { bancoLimpo, limparTabelas } from './banco.js'

const pagina = (itens: unknown[]) => `<search :results-initials="${JSON.stringify({ results: itens }).replace(/"/g, '&quot;')}"></search>`

/** Página 1 tem os itens dados; página 2 vem vazia. */
function workanaFalsa(itens: unknown[]): Buscar {
  return async (url) => ({ status: 200, corpo: url.includes('page=2') ? pagina([]) : pagina(itens) })
}

function pushFalso() {
  const enviados: { endpoint: string; aviso: Record<string, string> }[] = []
  const enviar = async (i: { endpoint: string }, c: string) => {
    if (i.endpoint.includes('saiu')) throw Object.assign(new Error('Gone'), { statusCode: 410 })
    enviados.push({ endpoint: i.endpoint, aviso: JSON.parse(c) })
  }
  return { enviados, enviar }
}

beforeAll(bancoLimpo)
beforeEach(limparTabelas)
afterAll(fecharDb)

describe('robô', () => {
  it('na primeira vez só guarda, sem avisar', async () => {
    await salvarInscricao({ endpoint: 'https://push/celular', keys: { p256dh: 'a', auth: 'b' } })
    const push = pushFalso()
    const r = await rodarRobo({ buscar: workanaFalsa(ITENS), enviar: push.enviar, pausaMs: 0 })
    expect(r).toMatchObject({ primeiraVez: true, encontradas: 3, novas: 3, notificadas: 0 })
    expect(push.enviados).toHaveLength(0)
  })

  it('avisa só das vagas novas que combinam, uma vez cada', async () => {
    await rodarRobo({ buscar: workanaFalsa(ITENS.slice(0, 1)), pausaMs: 0 })
    await salvarInscricao({ endpoint: 'https://push/celular', keys: { p256dh: 'a', auth: 'b' } })
    await salvarInscricao({ endpoint: 'https://push/saiu', keys: { p256dh: 'a', auth: 'b' } })
    const push = pushFalso()

    const r = await rodarRobo({ buscar: workanaFalsa(ITENS), enviar: push.enviar, pausaMs: 0 })
    // novas: wordpress (excluída) e integração por hora (combina)
    expect(r).toMatchObject({ primeiraVez: false, novas: 2, notificadas: 1 })
    expect(push.enviados).toHaveLength(1)
    expect(push.enviados[0].aviso.titulo).toBe('Integração Bling com loja')
    expect(push.enviados[0].aviso.url).toMatch(/^\/vaga\/\d+$/)

    // aparelho que saiu (410) foi apagado
    const inscricoes = await db()`select endpoint from inscricao_push`
    expect(inscricoes.map((i) => i.endpoint)).toEqual(['https://push/celular'])

    // rodar de novo não repete aviso
    const de_novo = await rodarRobo({ buscar: workanaFalsa(ITENS), enviar: push.enviar, pausaMs: 0 })
    expect(de_novo.novas).toBe(0)
    expect(push.enviados).toHaveLength(1)
  })

  it('muitas vagas novas viram um aviso só', async () => {
    await rodarRobo({ buscar: workanaFalsa(ITENS.slice(0, 1)), pausaMs: 0 })
    await salvarInscricao({ endpoint: 'https://push/celular', keys: { p256dh: 'a', auth: 'b' } })
    const push = pushFalso()
    const varias = Array.from({ length: 5 }, (_, i) => ({ ...ITENS[0], slug: `api-${i}`, title: `API número ${i}` }))
    await rodarRobo({ buscar: workanaFalsa(varias), enviar: push.enviar, pausaMs: 0 })
    expect(push.enviados).toHaveLength(1)
    expect(push.enviados[0].aviso.titulo).toBe('5 vagas novas que combinam com você')
  })

  it('página bloqueada vira erro registrado, sem apagar nada', async () => {
    const bloqueada: Buscar = async () => ({ status: 403, corpo: 'Just a moment...' })
    await expect(rodarRobo({ buscar: bloqueada, pausaMs: 0 })).rejects.toThrow('Nenhuma vaga lida (respostas: 403)')
    const [e] = await db()`select erro, fim from execucao_robo`
    expect(e.erro).toContain('403')
    expect(e.fim).not.toBeNull()
  })

  it('tenta o pedido em JSON quando o HTML vem sem vagas', async () => {
    const pedidos: Record<string, string>[] = []
    const buscar: Buscar = async (_url, cab) => {
      pedidos.push(cab)
      const xhr = cab['X-Requested-With'] === 'XMLHttpRequest'
      return { status: 200, corpo: xhr ? JSON.stringify({ results: ITENS.slice(0, 1) }) : '<html></html>' }
    }
    const r = await rodarRobo({ buscar, pausaMs: 0 })
    expect(r.encontradas).toBe(1)
    expect(r.leituras[0].fonte).toBe('json')
  })
})

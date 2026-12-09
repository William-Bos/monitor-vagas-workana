import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, fecharDb } from '../lib/db.js'
import { avisarNovidade, NOVIDADES } from '../lib/novidades.js'
import { bancoLimpo, limparTabelas } from './banco.js'

describe('aviso de novidade', () => {
  beforeAll(bancoLimpo)
  beforeEach(async () => {
    await limparTabelas()
    await db()`delete from configuracao where chave = 'novidade_avisada'`
    await db()`insert into inscricao_push (endpoint, p256dh, auth) values ('https://push.teste/1', 'p', 'a')`
  })
  afterAll(fecharDb)

  it('avisa uma vez por novidade', async () => {
    const enviados: string[] = []
    const enviar = async (_i: unknown, c: string) => void enviados.push(c)
    expect(await avisarNovidade(enviar)).toBe(true)
    expect(await avisarNovidade(enviar)).toBe(false)
    expect(enviados).toHaveLength(1)
    expect(JSON.parse(enviados[0]).titulo).toContain(NOVIDADES[0].titulo)
  })
})

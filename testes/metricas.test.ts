import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, fecharDb } from '../lib/db.js'
import { FILTROS_PADRAO } from '../lib/filtros.js'
import { calcularMetricas } from '../lib/metricas.js'
import { inserirNovas, mudarStatus } from '../lib/vagas.js'
import { extrairVagas } from '../lib/workana.js'
import { HTML_COM_ATRIBUTO } from './exemplos.js'
import { bancoLimpo, limparTabelas } from './banco.js'

beforeAll(bancoLimpo)
beforeEach(limparTabelas)
afterAll(fecharDb)

describe('métricas', () => {
  it('conta status, propostas no período, tempo até enviar e valor médio', async () => {
    const [a, b, c] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
    await db()`update vaga set encontrada_em = now() - interval '40 minutes' where id = ${a.id}`
    await mudarStatus(a.id, 'interessa')
    await mudarStatus(a.id, 'proposta_enviada')
    await mudarStatus(a.id, 'proposta_enviada') // repetido não conta
    await mudarStatus(b.id, 'descartada')
    const m = await calcularMetricas({ ...FILTROS_PADRAO, cotacaoDolar: 5 })
    expect(m).toMatchObject({ lidas: 3, combinam: 2, enviadas: 1, descartadas: 1, enviadasHoje: 1, enviadas7d: 1, ticketMedio: 2500 })
    expect(m.minutosAteEnviar).toBeGreaterThanOrEqual(39)
    expect(m.porDia).toHaveLength(14)
    expect(m.porDia.at(-1)).toMatchObject({ lidas: 3, enviadas: 1, descartadas: 1 })
    const eventos = await db()`select status from evento_status where vaga_id = ${a.id} order by id`
    expect(eventos.map((e) => e.status)).toEqual(['interessa', 'proposta_enviada'])
    expect(c).toBeTruthy()
  })
})

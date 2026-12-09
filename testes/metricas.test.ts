import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, fecharDb } from '../lib/db.js'
import { FILTROS_PADRAO } from '../lib/filtros.js'
import { calcularMetricas } from '../lib/metricas.js'
import { completarTextos, inserirNovas, listarVagas, mudarStatus, voltarStatus } from '../lib/vagas.js'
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
    // somado (perto da meia-noite a vaga de 40 min atrás cai no dia anterior)
    const soma = (k: 'lidas' | 'enviadas' | 'descartadas') => m.porDia.reduce((t, d) => t + d[k], 0)
    expect([soma('lidas'), soma('enviadas'), soma('descartadas')]).toEqual([3, 1, 1])
    const eventos = await db()`select status from evento_status where vaga_id = ${a.id} order by id`
    expect(eventos.map((e) => e.status)).toEqual(['interessa', 'proposta_enviada'])
    expect(c).toBeTruthy()
  })

  it('aprovada guarda o valor ganho e entra nos ganhos; desfazer apaga o valor', async () => {
    const [a, b] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
    for (const id of [a.id, b.id]) {
      await mudarStatus(id, 'interessa')
      await mudarStatus(id, 'proposta_enviada')
    }
    expect(await mudarStatus(a.id, 'aprovada', 1200)).toEqual({ ok: true, status: 'aprovada' })
    const m = await calcularMetricas(FILTROS_PADRAO)
    expect(m).toMatchObject({ aprovadas: 1, enviadas: 2, ganhoTotal: 1200, ganho30d: 1200, taxaAprovacao: 50 })
    const [v] = (await listarVagas(FILTROS_PADRAO, 'aprovada'))
    expect(v.valorGanho).toBe(1200)
    expect(await voltarStatus(a.id)).toEqual({ ok: true, status: 'proposta_enviada' })
    expect((await calcularMetricas(FILTROS_PADRAO)).ganhoTotal).toBe(0)
    const [w] = (await listarVagas(FILTROS_PADRAO, 'proposta_enviada')).filter((x) => x.id === a.id)
    expect(w.valorGanho).toBeNull()
  })

  it('segue o fluxo e desfaz passos sem deixar rastro nas métricas', async () => {
    const [a, b] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
    expect(await mudarStatus(a.id, 'interessa')).toEqual({ ok: true, status: 'interessa' })
    expect(await mudarStatus(a.id, 'proposta_enviada')).toEqual({ ok: true, status: 'proposta_enviada' })
    // enviada não volta a ser "nova" nem é descartada direto: só desfazendo
    expect(await mudarStatus(a.id, 'nova')).toEqual({ ok: false, motivo: 'invalida' })
    expect(await mudarStatus(a.id, 'descartada')).toEqual({ ok: false, motivo: 'invalida' })
    expect(await voltarStatus(a.id)).toEqual({ ok: true, status: 'interessa' })
    expect((await calcularMetricas(FILTROS_PADRAO)).enviadas7d).toBe(0)
    expect(await voltarStatus(a.id)).toEqual({ ok: true, status: 'nova' })
    expect(await voltarStatus(a.id)).toEqual({ ok: false, motivo: 'invalida' })

    // descartar e recuperar volta para onde estava
    await mudarStatus(b.id, 'interessa')
    await mudarStatus(b.id, 'descartada')
    expect(await voltarStatus(b.id)).toEqual({ ok: true, status: 'interessa' })
    expect((await calcularMetricas(FILTROS_PADRAO)).descartadas).toBe(0)
    const eventos = await db()`select status from evento_status where vaga_id = ${b.id} order by id`
    expect(eventos.map((e) => e.status)).toEqual(['interessa'])
  })

  it('data de publicação só fica mais antiga a cada leitura e atualiza as propostas', async () => {
    const vagas = extrairVagas(HTML_COM_ATRIBUTO).vagas.map((v) => ({ ...v, publicadaTexto: 'há 2 horas', propostas: 3 }))
    await inserirNovas(vagas, true)
    const agora = new Date()
    await completarTextos([{ ...vagas[0], publicadaTexto: 'há 3 horas', propostas: 9 }], agora)
    await completarTextos([{ ...vagas[0], publicadaTexto: 'há 1 hora', propostas: 9 }], agora)
    const [v] = (await listarVagas(FILTROS_PADRAO, null)).filter((x) => x.slug === vagas[0].slug)
    const horas = (agora.getTime() - new Date(v.publicadaEm).getTime()) / 3_600_000
    expect(Math.round(horas)).toBe(3)
    expect(v.propostas).toBe(9)
    // a lista vem da mais recente para a mais antiga
    const lista = await listarVagas(FILTROS_PADRAO, null)
    expect(lista.at(-1)!.slug).toBe(vagas[0].slug)
  })
})

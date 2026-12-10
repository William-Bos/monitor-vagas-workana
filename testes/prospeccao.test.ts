import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { fecharDb } from '../lib/db.js'
import { criarToken } from '../lib/sessao.js'
import * as rota from '../api/prospeccao.js'
import { FERRAMENTAS_PROSPECCAO as F } from '../conector/ferramentas-prospeccao.js'
import { digitosTelefone, ehCelular, linkWhatsApp, pedidoProspeccao } from '../lib/tipos-prospeccao.js'
import { bancoLimpo, limparTabelas } from './banco.js'

const BASE = 'https://monitor.teste'
let cookie = ''
const pedido = (metodo: string, corpo?: unknown, busca = '') =>
  new Request(`${BASE}/api/prospeccao${busca}`, {
    method: metodo,
    headers: { cookie, 'content-type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })

const empresa = (buscaId: number, extra: Record<string, unknown> = {}) => ({
  busca_id: buscaId,
  nome: 'Odonto Center',
  bairro: 'Olaria',
  telefone: '(51) 99802-3649',
  nota: 5,
  avaliacoes: 85,
  site: 'instagram',
  link_maps: 'https://www.google.com/maps/place/Odonto+Center',
  prioridade: 2,
  diagnostico: 'Só Instagram; atende família.',
  solucao: 'Página do bairro + agenda pelo WhatsApp',
  mensagem: 'Oi, tudo bem? Sou o William...',
  proposta: 'As avaliações mostram...',
  ...extra,
})

beforeAll(bancoLimpo)
beforeEach(async () => {
  await limparTabelas()
  cookie = `sessao=${await criarToken()}`
})
afterAll(fecharDb)

describe('telefones', () => {
  it('normaliza e reconhece celular', () => {
    expect(digitosTelefone('(51) 99802-3649')).toBe('51998023649')
    expect(digitosTelefone('+55 51 3031-1020')).toBe('5130311020')
    expect(digitosTelefone('051 3466-1311')).toBe('5134661311')
    expect(ehCelular('51998023649')).toBe(true)
    expect(ehCelular('5130311020')).toBe(false)
    expect(linkWhatsApp('51998023649', 'Oi, tudo?')).toBe('https://wa.me/5551998023649?text=Oi%2C%20tudo%3F')
  })
})

describe('clientes locais', () => {
  it('exige login', async () => {
    cookie = ''
    expect((await rota.GET(pedido('GET'))).status).toBe(401)
  })

  it('cria a busca, o Claude grava as empresas e o app mostra', async () => {
    expect((await rota.POST(pedido('POST', { cidade: '', ramo: 'barbearia' }))).status).toBe(400)
    const r = await rota.POST(pedido('POST', { cidade: 'Canoas', ramo: 'dentista', quantidade: 99 }))
    expect(r.status).toBe(201)
    const { busca, pedido: texto } = await r.json()
    expect(busca.quantidade).toBe(30)
    expect(texto).toBe(pedidoProspeccao(busca))
    expect(texto).toContain(`busca_id ${busca.id}`)

    const lido = (await F.ler_prospeccao.rodar({})) as { buscas_pendentes: { busca_id: number }[]; como_prospectar: string }
    expect(lido.buscas_pendentes.map((b) => b.busca_id)).toEqual([busca.id])
    expect(lido.como_prospectar).toContain('Google Maps')

    expect(await F.registrar_empresa_prospeccao.rodar(empresa(busca.id))).toMatchObject({ ok: true })
    await expect(F.registrar_empresa_prospeccao.rodar(empresa(busca.id, { telefone: '' }))).rejects.toThrow(/telefone/)
    await expect(F.registrar_empresa_prospeccao.rodar(empresa(busca.id, { mensagem: ' ' }))).rejects.toThrow(/mensagem/)
    // mesmo número escrito de outro jeito = repetida
    expect(await F.registrar_empresa_prospeccao.rodar(empresa(busca.id, { telefone: '+55 51 99802 3649' }))).toMatchObject({ repetida: true })
    expect(
      await F.registrar_empresa_prospeccao.rodar(empresa(busca.id, { nome: 'Gold', telefone: '(51) 3031-8693', prioridade: 1, link_maps: 'https://evil.example' })),
    ).toMatchObject({ ok: true })

    const comBusca = (await F.ler_prospeccao.rodar({ busca_id: busca.id })) as { busca: { ja_gravadas: number }; telefones_ja_gravados: string[] }
    expect(comBusca.busca.ja_gravadas).toBe(2)
    expect(comBusca.telefones_ja_gravados).toEqual(['51998023649', '5130318693'])

    expect(await F.concluir_busca_prospeccao.rodar({ busca_id: busca.id, resumo: '2 clínicas' })).toMatchObject({ ok: true, empresas: 2 })

    const { buscas } = await (await rota.GET(pedido('GET'))).json()
    expect(buscas).toHaveLength(1)
    expect(buscas[0].resumo).toBe('2 clínicas')
    const [primeira, segunda] = buscas[0].empresas
    expect(primeira).toMatchObject({ nome: 'Gold', prioridade: 1, celular: false, linkMaps: null })
    expect(segunda).toMatchObject({ nome: 'Odonto Center', celular: true, telefoneDigitos: '51998023649', status: 'nova' })

    expect((await rota.PATCH(pedido('PATCH', { empresa: segunda.id, status: 'enviada' }))).status).toBe(200)
    expect((await rota.PATCH(pedido('PATCH', { empresa: segunda.id, status: 'xyz' }))).status).toBe(400)
    const depois = await (await rota.GET(pedido('GET'))).json()
    expect(depois.buscas[0].empresas[1].status).toBe('enviada')

    expect((await rota.DELETE(pedido('DELETE', undefined, `?busca=${busca.id}`))).status).toBe(200)
    expect((await (await rota.GET(pedido('GET'))).json()).buscas).toEqual([])
  })

  it('busca que não existe', async () => {
    await expect(F.registrar_empresa_prospeccao.rodar(empresa(999))).rejects.toThrow(/Busca/)
    await expect(F.concluir_busca_prospeccao.rodar({ busca_id: 999, resumo: 'x' })).rejects.toThrow(/Busca/)
  })
})

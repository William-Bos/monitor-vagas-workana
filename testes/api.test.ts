import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { fecharDb } from '../lib/db.js'
import { inserirNovas } from '../lib/vagas.js'
import { criarToken, tokenValido } from '../lib/sessao.js'
import { extrairVagas } from '../lib/workana.js'
import * as login from '../api/login.js'
import * as vagas from '../api/vagas.js'
import * as vaga from '../api/vaga.js'
import * as filtros from '../api/filtros.js'
import * as push from '../api/push.js'
import * as receber from '../api/receber.js'
import { decidirOlhada, pausarOlhadas } from '../lib/ritmo.js'
import * as chave from '../api/chave-extensao.js'
import { HTML_COM_ATRIBUTO } from './exemplos.js'
import { bancoLimpo, limparTabelas } from './banco.js'

const BASE = 'https://monitor.teste'
let cookie = ''

function pedido(caminho: string, metodo = 'GET', corpo?: unknown, extra: Record<string, string> = {}) {
  return new Request(BASE + caminho, {
    method: metodo,
    headers: { cookie, 'content-type': 'application/json', 'x-forwarded-for': '1.1.1.1', ...extra },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
}

beforeAll(bancoLimpo)
beforeEach(async () => {
  await limparTabelas()
  cookie = ''
})
afterAll(fecharDb)

describe('login', () => {
  it('senha certa devolve cookie seguro e abre as rotas', async () => {
    expect((await vagas.GET(pedido('/api/vagas'))).status).toBe(401)
    const r = await login.POST(pedido('/api/login', 'POST', { senha: 'senha-de-teste-bem-longa' }))
    expect(r.status).toBe(200)
    const set = r.headers.get('set-cookie')!
    expect(set).toMatch(/HttpOnly/)
    expect(set).toMatch(/Secure/)
    expect(set).toMatch(/SameSite=Strict/)
    cookie = set.split(';')[0]
    expect((await vagas.GET(pedido('/api/vagas'))).status).toBe(200)
  })

  it('bloqueia depois de 5 erros do mesmo IP', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await login.POST(pedido('/api/login', 'POST', { senha: 'errada' }))).status).toBe(401)
    }
    expect((await login.POST(pedido('/api/login', 'POST', { senha: 'senha-de-teste-bem-longa' }))).status).toBe(429)
    // outro IP ainda consegue
    const outro = await login.POST(pedido('/api/login', 'POST', { senha: 'senha-de-teste-bem-longa' }, { 'x-forwarded-for': '2.2.2.2' }))
    expect(outro.status).toBe(200)
  })

  it('token adulterado, vencido ou de outra senha não vale', async () => {
    const t = await criarToken()
    expect(await tokenValido(t)).toBe(true)
    expect(await tokenValido(t.slice(0, -2) + 'xx')).toBe(false)
    expect(await tokenValido(await criarToken(Date.now() - 31 * 86400_000))).toBe(false)
    process.env.APP_SENHA = 'outra-senha-bem-comprida'
    expect(await tokenValido(t)).toBe(false)
    process.env.APP_SENHA = 'senha-de-teste-bem-longa'
  })

  it('recusa senha curta configurada no servidor', async () => {
    process.env.APP_SENHA = 'curta'
    const r = await login.POST(pedido('/api/login', 'POST', { senha: 'curta' }))
    expect(r.status).toBe(500)
    expect((await r.json()).erro).toContain('12 caracteres')
    process.env.APP_SENHA = 'senha-de-teste-bem-longa'
  })
})

describe('vagas, filtros e push', () => {
  beforeEach(async () => {
    cookie = `sessao=${await criarToken()}`
    await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
  })

  it('lista com o resultado do filtro e muda status', async () => {
    const r = await (await vagas.GET(pedido('/api/vagas'))).json()
    expect(r.vagas).toHaveLength(3)
    const wp = r.vagas.find((v: { slug: string }) => v.slug === 'site-wordpress')
    expect(wp).toMatchObject({ combina: false, motivo: 'Tem "wordpress"', status: 'nova' })

    const id = r.vagas[0].id
    const detalhe = await (await vaga.GET(pedido(`/api/vaga?id=${id}`))).json()
    expect(detalhe.prompt).toContain(detalhe.vaga.titulo)

    expect((await vaga.PATCH(pedido(`/api/vaga?id=${id}`, 'PATCH', { status: 'interessa' }))).status).toBe(200)
    expect((await vaga.PATCH(pedido(`/api/vaga?id=${id}`, 'PATCH', { status: 'xyz' }))).status).toBe(400)
    expect((await vaga.PATCH(pedido(`/api/vaga?id=${id}`, 'PATCH', { status: 'nova' }))).status).toBe(409)
    const volta = await vaga.PATCH(pedido(`/api/vaga?id=${id}`, 'PATCH', { voltar: true }))
    expect(await volta.json()).toEqual({ ok: true, status: 'nova' })
    expect((await vaga.PATCH(pedido(`/api/vaga?id=${id}`, 'PATCH', { status: 'interessa' }))).status).toBe(200)
    const so = await (await vagas.GET(pedido('/api/vagas?status=interessa'))).json()
    expect(so.vagas.map((v: { id: number }) => v.id)).toEqual([id])
    expect(so.contagem).toMatchObject({ interessa: 1, nova: 2 })
  })

  it('mudar filtro reclassifica as vagas na hora', async () => {
    const atual = await (await filtros.GET(pedido('/api/filtros'))).json()
    const r = await filtros.PUT(pedido('/api/filtros', 'PUT', { ...atual, excluir: [] }))
    expect(r.status).toBe(200)
    const lista = await (await vagas.GET(pedido('/api/vagas'))).json()
    expect(lista.vagas.find((v: { slug: string }) => v.slug === 'site-wordpress').combina).toBe(true) // tem "API" nas habilidades
    expect((await filtros.PUT(pedido('/api/filtros', 'PUT', { ...atual, idiomas: [] }))).status).toBe(400)
  })

  it('entrega a chave pública e guarda a inscrição', async () => {
    const { chavePublica } = await (await push.GET(pedido('/api/push'))).json()
    expect(chavePublica).toMatch(/^[A-Za-z0-9_-]{80,}$/)
    const ok = await push.POST(pedido('/api/push', 'POST', { endpoint: 'https://push/x', keys: { p256dh: 'p', auth: 'a' } }))
    expect(ok.status).toBe(200)
    const ruim = await push.POST(pedido('/api/push', 'POST', { endpoint: 'http://inseguro', keys: {} }))
    expect(ruim.status).toBe(400)
  })

  it('extensão só entra com a chave e recebe as URLs dos idiomas', async () => {
    const { chave: k } = await (await chave.GET(pedido('/api/chave-extensao'))).json()
    expect(k).toMatch(/^[A-Za-z0-9_-]{32}$/)
    cookie = ''
    expect((await chave.GET(pedido('/api/chave-extensao'))).status).toBe(401)
    expect((await receber.GET(pedido('/api/receber', 'GET', undefined, { authorization: 'Bearer errada' }))).status).toBe(401)

    const auth = { authorization: `Bearer ${k}` }
    const { urls } = await (await receber.GET(pedido('/api/receber', 'GET', undefined, auth))).json()
    expect(urls).toEqual(['https://www.workana.com/jobs?category=it-programming%2Cfinance-management&language=pt&publication=1d'])
    // O outro PC pergunta logo depois: pula esta vez (a Workana não vê leituras demais do mesmo lugar).
    const segunda = await (await receber.GET(pedido('/api/receber', 'GET', undefined, auth))).json()
    expect(segunda.urls).toEqual([])
    expect(segunda.intervalo).toEqual({ min: 3, max: 6 })

    const r = await (await receber.POST(pedido('/api/receber', 'POST', { html: HTML_COM_ATRIBUTO }, auth))).json()
    expect(r).toMatchObject({ encontradas: 3, novas: 0, erro: null }) // já estavam no banco
    expect((await receber.POST(pedido('/api/receber', 'POST', { erro: 'verificação' }, auth))).status).toBe(200)
    expect((await receber.POST(pedido('/api/receber', 'POST', {}, auth))).status).toBe(400)

    // gerar outra chave derruba a antiga
    cookie = `sessao=${await criarToken()}`
    await chave.POST(pedido('/api/chave-extensao', 'POST'))
    expect((await receber.GET(pedido('/api/receber', 'GET', undefined, auth))).status).toBe(401)
  })
})

describe('ritmo da Workana com 2 PCs', () => {
  it('no máximo 1 olhada a cada 3 min, página de vaga a cada 8 min, e pausa depois de bloqueio', () => {
    const t = Date.now() + 3_600_000
    expect(decidirOlhada(t)).toEqual({ lista: true, detalhe: true })
    expect(decidirOlhada(t + 60_000).lista).toBe(false)
    expect(decidirOlhada(t + 4 * 60_000)).toEqual({ lista: true, detalhe: false })
    expect(decidirOlhada(t + 9 * 60_000)).toEqual({ lista: true, detalhe: true })
    pausarOlhadas(30, t + 9 * 60_000)
    expect(decidirOlhada(t + 20 * 60_000).lista).toBe(false)
    expect(decidirOlhada(t + 40 * 60_000).lista).toBe(true)
  })
})

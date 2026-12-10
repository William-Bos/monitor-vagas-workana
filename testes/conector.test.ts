import { createHash, randomBytes } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, fecharDb } from '../lib/db.js'
import { contarEnvios, mudarFilaEnvio } from '../lib/envio.js'
import * as mockupApi from '../api/mockup.js'
import { inserirNovas, mudarStatus, obterVaga } from '../lib/vagas.js'
import { obterFiltros } from '../lib/config.js'
import { contarFila, criarGrupo, listarGrupos, obterProposta, salvarPng, pedirOutraVersao } from '../lib/proposta.js'
import { extrairVagas } from '../lib/workana.js'
import { mcp } from '../conector/mcp.js'
import { autorizar, metadadosAutorizacao, metadadosRecurso, registrar, token } from '../conector/oauth.js'
import { HTML_COM_ATRIBUTO } from './exemplos.js'
import { bancoLimpo, limparTabelas } from './banco.js'

const BASE = 'https://monitor.teste'
const VOLTA = 'https://claude.ai/api/mcp/auth_callback'

beforeAll(bancoLimpo)
beforeEach(limparTabelas)
afterAll(fecharDb)

/** Faz o caminho inteiro que o Claude faz ao adicionar o conector. */
async function conectar(senha = 'senha-de-teste-bem-longa') {
  const reg = await registrar(new Request(`${BASE}/oauth/register`, { method: 'POST', body: JSON.stringify({ client_name: 'Claude', redirect_uris: [VOLTA] }) }))
  const { client_id } = await reg.json()
  const verificador = randomBytes(32).toString('base64url')
  const desafio = createHash('sha256').update(verificador).digest('base64url')
  const campos = { response_type: 'code', client_id, redirect_uri: VOLTA, code_challenge: desafio, code_challenge_method: 'S256', state: 'xyz' }
  const tela = await autorizar(new Request(`${BASE}/oauth/authorize?${new URLSearchParams(campos)}`))
  expect(await tela.text()).toContain('Senha do app')
  const post = await autorizar(
    new Request(`${BASE}/oauth/authorize`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': '2.2.2.2' },
      body: new URLSearchParams({ ...campos, senha }),
    }),
  )
  if (post.status !== 302) return { post }
  const local = new URL(post.headers.get('location')!)
  expect(local.searchParams.get('state')).toBe('xyz')
  const tk = await token(
    new Request(`${BASE}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: local.searchParams.get('code')!, client_id, redirect_uri: VOLTA, code_verifier: verificador }),
    }),
  )
  return { post, tokens: await tk.json(), client_id, codigo: local.searchParams.get('code')!, verificador }
}

let seq = 1
const rpc = (acesso: string, method: string, params?: unknown) =>
  mcp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${acesso}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: seq++, method, params }) }))
const chamar = async (acesso: string, name: string, args: unknown = {}) => {
  const r = await (await rpc(acesso, 'tools/call', { name, arguments: args })).json()
  const texto = r.result.content[0].text
  return r.result.isError ? { erro: texto } : JSON.parse(texto)
}

describe('conector do Claude', () => {
  it('publica os metadados que o Claude procura', async () => {
    expect(await metadadosRecurso(new Request(`${BASE}/.well-known/oauth-protected-resource`)).json()).toMatchObject({ resource: `${BASE}/mcp`, authorization_servers: [BASE] })
    expect(await metadadosAutorizacao(new Request(BASE)).json()).toMatchObject({ code_challenge_methods_supported: ['S256'], registration_endpoint: `${BASE}/oauth/register` })
  })

  it('sem token devolve 401 apontando os metadados', async () => {
    const r = await mcp(new Request(`${BASE}/mcp`, { method: 'POST', body: '{}' }))
    expect(r.status).toBe(401)
    expect(r.headers.get('www-authenticate')).toContain(`${BASE}/.well-known/oauth-protected-resource`)
  })

  it('não aceita voltar para outro site nem senha errada', async () => {
    const reg = await registrar(new Request(`${BASE}/oauth/register`, { method: 'POST', body: JSON.stringify({ redirect_uris: ['https://malicioso.com/cb'] }) }))
    expect(reg.status).toBe(400)
    const { post } = await conectar('senha-errada-qualquer')
    expect(post.status).toBe(200)
    expect(await post.text()).toContain('Senha errada')
  })

  it('código vale uma vez só e renovação gira o token', async () => {
    const { tokens, client_id, codigo, verificador } = (await conectar()) as { tokens: { refresh_token: string; access_token: string }; client_id: string; codigo: string; verificador: string }
    expect(tokens.access_token).toBeTruthy()
    const repetido = await token(new Request(`${BASE}/oauth/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: codigo, client_id, redirect_uri: VOLTA, code_verifier: verificador }) }))
    expect(repetido.status).toBe(400)
    const ren = async () => token(new Request(`${BASE}/oauth/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id }) }))
    expect((await ren()).status).toBe(200)
    expect((await ren()).status).toBe(400) // o antigo já não vale
  })

  it('o Claude lê as vagas sem análise, grava nota, obs e relatório', async () => {
    const { tokens } = await conectar()
    const acesso = tokens.access_token
    const init = await (await rpc(acesso, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } })).json()
    expect(init.result.protocolVersion).toBe('2025-06-18')
    const nomes = (await (await rpc(acesso, 'tools/list')).json()).result.tools.map((t: { name: string }) => t.name)
    expect(nomes).toEqual(expect.arrayContaining(['ler_criterios', 'listar_vagas_sem_analise', 'registrar_analise', 'registrar_relatorio']))

    await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
    expect((await chamar(acesso, 'ler_criterios')).vagas_sem_analise).toBe(3)
    const lista = await chamar(acesso, 'listar_vagas_sem_analise')
    expect(lista).toHaveLength(3)

    const ok = await chamar(acesso, 'registrar_analise', {
      vaga_id: lista[0].id, nota: 9, resumo: 'Encaixe perfeito', obs: 'Perguntar volume de mensagens', etiquetas: ['Boa para mim', 'WhatsApp IA'], rascunho_proposta: 'Olá!',
      pontos_bons: ['Usa Python', 'Pagamento verificado'], pontos_ruins: ['Muitas propostas'], perguntas: ['Qual o volume?'], solucao: 'Reaproveitar o atendente',
      titulo_pt: 'Robô de WhatsApp para loja', descricao_pt: 'Descrição em português', idioma_original: 'es',
    })
    expect(ok.traduzida).toBe(true)
    expect(ok.etiquetas).toEqual(['boa-para-mim', 'whatsapp-ia'])
    expect((await chamar(acesso, 'registrar_analise', { vaga_id: lista[1].id, nota: 11, resumo: 'x' })).erro).toMatch(/0 a 10/)
    expect(await chamar(acesso, 'listar_vagas_sem_analise')).toHaveLength(2) // não repete

    await chamar(acesso, 'anotar_vaga', { vaga_id: lista[0].id, obs: 'Cliente respondeu rápido', etiquetas: ['urgente'] })
    const busca = await chamar(acesso, 'buscar_vagas', { etiqueta: 'boa-para-mim', nota_minima: 8 })
    expect(busca).toHaveLength(1)
    expect(busca[0].analise).toMatchObject({ pontosBons: ['Usa Python', 'Pagamento verificado'], pontosRuins: ['Muitas propostas'], perguntas: ['Qual o volume?'], solucao: 'Reaproveitar o atendente' })
    expect(busca[0].traducao_pt).toMatchObject({ titulo: 'Robô de WhatsApp para loja', idiomaOriginal: 'es' })
    expect(busca[0].analise.obs).toBe('Perguntar volume de mensagens\nCliente respondeu rápido')
    expect(busca[0].analise.etiquetas).toEqual(expect.arrayContaining(['urgente', 'boa-para-mim']))

    const rel = await chamar(acesso, 'registrar_relatorio', { resumo: '3 vagas, 1 excelente', destaques: [lista[0].id] })
    expect(rel.ok).toBe(true)
    const rels = await chamar(acesso, 'ver_relatorios')
    expect(rels[0].destaques[0]).toMatchObject({ id: lista[0].id, nota: 9 })
  })
  it('prepara proposta + mockup das vagas em Interessa e refaz quando o William pede', async () => {
    const { tokens } = await conectar()
    const acesso = tokens.access_token
    const [a, b] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
    expect(await chamar(acesso, 'listar_propostas_a_fazer')).toHaveLength(0)
    await mudarStatus(a.id, 'interessa')
    await mudarStatus(b.id, 'interessa')
    expect((await chamar(acesso, 'ler_criterios')).propostas_a_fazer).toBe(2)
    const lista = await chamar(acesso, 'listar_propostas_a_fazer')
    expect(lista.map((v: { id: number }) => v.id).sort()).toEqual([a.id, b.id].sort())

    const html = '<!doctype html><html><body style="width:1280px;height:800px">Painel</body></html>'
    expect((await chamar(acesso, 'registrar_proposta', { vaga_id: a.id, proposta: 'Olá, tudo bem? Já trabalhei com algo bem parecido...', mockups: [] })).erro).toMatch(/mockup/)
    const ok = await chamar(acesso, 'registrar_proposta', {
      vaga_id: a.id,
      proposta: 'Olá, tudo bem? Boa tarde!\n\nJá trabalhei com algo bem parecido: montei um atendente...',
      mockups: [{ titulo: 'Painel', formato: 'desktop', html }, { titulo: 'Conversa', formato: 'celular', html }],
      valor_reais: 1350, prazo_dias: 7, horas: 27, observacao: 'Fase 2: relatórios',
    })
    expect(ok).toMatchObject({ ok: true, mockups: 2 })
    expect(await chamar(acesso, 'listar_propostas_a_fazer')).toHaveLength(1)
    const p = await obterProposta(a.id)
    expect(p).toMatchObject({ valorReais: 1350, prazoDias: 7, horas: 27, refazer: false })
    expect(p!.mockups[1]).toMatchObject({ titulo: 'Conversa', formato: 'celular' })
    expect((await obterVaga(a.id, await obterFiltros()))!.temProposta).toBe(true)

    // Em outro idioma, precisa vir também a versão em português (só para o William ler).
    const ingles = 'Hello, how are you? I have worked with something very similar: I built a WhatsApp assistant with AI for a clinic and we will deliver the first version soon.'
    expect((await chamar(acesso, 'registrar_proposta', { vaga_id: a.id, proposta: ingles, mockups: [{ titulo: 'Tela', formato: 'desktop', html }] })).erro).toMatch(/proposta_pt/)
    await chamar(acesso, 'registrar_proposta', {
      vaga_id: a.id, proposta: ingles, proposta_pt: 'Olá, tudo bem? Já trabalhei com algo bem parecido: montei um atendente de WhatsApp com IA.', mockups: [{ titulo: 'Tela', formato: 'desktop', html }],
    })
    expect(await obterProposta(a.id)).toMatchObject({ texto: ingles, textoPt: expect.stringContaining('Olá') })
    await chamar(acesso, 'registrar_proposta', {
      vaga_id: a.id, proposta: 'Olá, tudo bem? Boa tarde!\n\nJá trabalhei com algo bem parecido: montei um atendente...',
      mockups: [{ titulo: 'Painel', formato: 'desktop', html }, { titulo: 'Conversa', formato: 'celular', html }],
      valor_reais: 1350, prazo_dias: 7, horas: 27, observacao: 'Fase 2: relatórios',
    })
    expect((await obterProposta(a.id))!.textoPt).toBeNull()

    expect(await pedirOutraVersao(a.id, 'mais curta')).toBe(true)
    expect((await obterVaga(a.id, await obterFiltros()))!.temProposta).toBe(false)
    const refazer = (await chamar(acesso, 'listar_propostas_a_fazer')).find((v: { id: number }) => v.id === a.id)
    expect(refazer).toMatchObject({ pedido_de_mudanca: 'mais curta' })
    expect(refazer.proposta_anterior).toContain('Boa tarde')
  })
  it('grupo: as vagas escolhidas vão para Interessa e o Claude faz só as do grupo', async () => {
    const { tokens } = await conectar()
    const acesso = tokens.access_token
    const [a, b, c] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
    const numero = await criarGrupo([a.id, b.id])
    expect(numero).toBeGreaterThan(0)
    expect((await obterVaga(a.id, await obterFiltros()))!.status).toBe('interessa')
    expect((await obterVaga(c.id, await obterFiltros()))!.status).toBe('nova')
    const lista = await chamar(acesso, 'listar_propostas_a_fazer', { grupo: numero })
    expect(lista.map((v: { id: number }) => v.id)).toEqual([a.id, b.id])
    expect((await chamar(acesso, 'listar_propostas_a_fazer', { grupo: 999 })).erro).toMatch(/não existe/)
    await chamar(acesso, 'registrar_proposta', {
      vaga_id: a.id, proposta: 'Olá, tudo bem? Boa tarde!\n\nJá trabalhei com algo bem parecido...', mockups: [{ titulo: 'Tela', formato: 'desktop', html: '<html><body>x</body></html>' }],
    })
    expect(await chamar(acesso, 'listar_propostas_a_fazer', { grupo: numero })).toHaveLength(1)
    expect((await listarGrupos())[0]).toMatchObject({ numero, total: 2, prontas: 1 })
    expect((await listarGrupos())[0].pedido).toContain(`grupo ${numero}`)
  })
  it('fila: as vagas mandadas pelo app vêm antes das outras em Interessa', async () => {
    const { tokens } = await conectar()
    const acesso = tokens.access_token
    const [a, b, c] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
    await db()`update vaga set status = 'interessa', atualizada_em = now() + interval '1 hour' where id in ${db()([a.id, b.id])}`
    expect(await contarFila()).toBe(0)
    await criarGrupo([c.id])
    expect(await contarFila()).toBe(1)
    const lista = await chamar(acesso, 'listar_propostas_a_fazer', { limite: 1 })
    expect(lista.map((v: { id: number }) => v.id)).toEqual([c.id])
    const uma = await chamar(acesso, 'listar_propostas_a_fazer', { vaga_id: b.id })
    expect(uma.map((v: { id: number }) => v.id)).toEqual([b.id])
    expect((await chamar(acesso, 'listar_propostas_a_fazer', { vaga_id: 99999 })).erro).toMatch(/não existe/)
  })
  it('envio com IA: fila, imagem com link aberto, preenchida e enviada', async () => {
    const { tokens } = await conectar()
    const acesso = tokens.access_token
    const [a, b] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas, true)
    await db()`update vaga set status = 'interessa' where id in ${db()([a.id, b.id])}`
    const html = '<html><body>tela</body></html>'
    await chamar(acesso, 'registrar_proposta', { vaga_id: a.id, proposta: 'Olá, tudo bem? Boa tarde!\n\nJá trabalhei com algo bem parecido...', valor_reais: 500, prazo_dias: 7, mockups: [{ titulo: 'Tela', formato: 'desktop', html }] })
    expect(await mudarFilaEnvio([a.id, b.id], true)).toBe(1) // b não tem proposta
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(200)])
    expect(await salvarPng(a.id, 0, png)).toBe(true)

    const [item] = await chamar(acesso, 'listar_envios')
    expect(item).toMatchObject({ vaga_id: a.id, valor_reais: 500, prazo_dias: 7, imagens_faltando: 0 })
    const url = new URL(item.imagens[0].url)
    expect(item.imagens[0].nome).toBe('1 - Tela.png')
    const imagem = await mockupApi.GET(new Request(`http://x${url.pathname}${url.search}`))
    expect(imagem.status).toBe(200)
    expect(imagem.headers.get('access-control-allow-origin')).toBe('*')
    const errada = await mockupApi.GET(new Request(`http://x/api/mockup?vaga=${a.id}&i=0&h=0000000000000000`))
    expect(errada.status).toBe(404)

    expect(await contarEnvios()).toEqual({ naFila: 1, preenchidas: 0 })
    expect(await chamar(acesso, 'marcar_preenchida', { vaga_id: a.id })).toMatchObject({ ok: true })
    expect(await chamar(acesso, 'listar_envios')).toEqual([])
    expect(await contarEnvios()).toEqual({ naFila: 0, preenchidas: 1 })
    expect((await obterProposta(a.id))!.envioIa).toBe('preenchida')
    expect(await chamar(acesso, 'marcar_enviada', { vaga_id: a.id })).toMatchObject({ ok: true })
    expect((await obterVaga(a.id, await obterFiltros()))!.status).toBe('proposta_enviada')
  })
})

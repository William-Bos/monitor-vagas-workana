import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, fecharDb } from '../lib/db.js'
import { inserirNovas, obterVaga } from '../lib/vagas.js'
import { extrairVagas } from '../lib/workana.js'
import { extrairDescricao, pedirDetalhe, proximoDetalhe, receberDetalhe } from '../lib/detalhe.js'
import { salvarTraducao } from '../lib/analise.js'
import { obterFiltros } from '../lib/config.js'
import { HTML_COM_ATRIBUTO } from './exemplos.js'
import { bancoLimpo, limparTabelas } from './banco.js'

const RESUMO = 'Buscamos um desenvolvedor para criar um sistema de atendimento com integração ao WhatsApp e painel…'
const COMPLETA = 'Buscamos um desenvolvedor para criar um sistema de atendimento com integração ao WhatsApp e painel para a equipe.\nPrecisa ter relatórios e login.'

const PAGINA = `<html><head><title>Vaga</title></head><body>
  <nav>Menu Entrar Cadastrar</nav>
  <div class="conteudo"><h1>Sistema</h1>
    <div class="specification"><p>Buscamos um desenvolvedor para criar um sistema de atendimento com integração ao WhatsApp e painel para a equipe.</p><p>Precisa ter relatórios e login.</p></div>
  </div><footer>Workana 2026</footer></body></html>`

describe('extrairDescricao', () => {
  it('acha o bloco que começa igual ao resumo, sem menu nem rodapé', () => {
    const d = extrairDescricao(PAGINA, RESUMO)!
    expect(d).toContain('Precisa ter relatórios e login.')
    expect(d).not.toContain('Menu')
    expect(d).not.toContain('Workana 2026')
  })
  it('usa o JSON-LD quando existe', () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', description: `<p>${COMPLETA}</p>` })}</script>`
    expect(extrairDescricao(html, RESUMO)).toContain('relatórios e login')
  })
  it('devolve null quando não acha', () => {
    expect(extrairDescricao('<html><body>nada</body></html>', RESUMO)).toBeNull()
  })
})

describe('fila de descrição completa', () => {
  beforeAll(bancoLimpo)
  beforeEach(limparTabelas)
  afterAll(fecharDb)

  it('prioriza a vaga pedida, grava a descrição e apaga a tradução do resumo', async () => {
    const [a, b] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas.slice(0, 2), false)
    await db()`update vaga set descricao = ${RESUMO} where id = ${a.id}`
    await salvarTraducao(a.id, 't', 'd', 'es')
    expect(await pedirDetalhe(a.id)).toBe(true)
    expect((await proximoDetalhe())?.id).toBe(a.id)
    expect(await receberDetalhe(a.id, PAGINA)).toEqual({ ok: true })
    const v = (await obterVaga(a.id, await obterFiltros()))!
    expect(v.descricaoCompleta).toBe(true)
    expect(v.descricao).toContain('relatórios e login')
    expect(v.traducao).toBeNull()
    // a pedida saiu da fila; segue para a próxima recente
    expect((await proximoDetalhe())?.id).toBe(b.id)
  })

  it('desiste depois de 2 tentativas', async () => {
    const [a] = await inserirNovas(extrairVagas(HTML_COM_ATRIBUTO).vagas.slice(0, 1), false)
    expect((await proximoDetalhe())?.id).toBe(a.id)
    expect((await proximoDetalhe())?.id).toBe(a.id)
    expect(await proximoDetalhe()).toBeNull()
  })
})

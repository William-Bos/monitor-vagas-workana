import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, fecharDb } from '../lib/db.js'
import { salvarInscricao } from '../lib/push.js'
import { processarPagina } from '../lib/processar.js'
import { ITENS } from './exemplos.js'
import { bancoLimpo, limparTabelas } from './banco.js'

const pagina = (itens: unknown[]) =>
  `<html><title>Trabalhos</title><search :results-initials="${JSON.stringify({ results: itens }).replace(/"/g, '&quot;')}"></search></html>`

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

describe('processar a página que a extensão mandou', () => {
  it('na primeira vez só guarda, sem avisar', async () => {
    await salvarInscricao({ endpoint: 'https://push/celular', keys: { p256dh: 'a', auth: 'b' } })
    const push = pushFalso()
    const r = await processarPagina(pagina(ITENS), push)
    expect(r).toMatchObject({ primeiraVez: true, encontradas: 3, novas: 3, notificadas: 0, erro: null })
    expect(push.enviados).toHaveLength(0)
  })

  it('avisa só das vagas novas que combinam, uma vez cada', async () => {
    await processarPagina(pagina(ITENS.slice(0, 1)))
    await salvarInscricao({ endpoint: 'https://push/celular', keys: { p256dh: 'a', auth: 'b' } })
    await salvarInscricao({ endpoint: 'https://push/saiu', keys: { p256dh: 'a', auth: 'b' } })
    const push = pushFalso()

    const r = await processarPagina(pagina(ITENS), push)
    // novas: wordpress (excluída) e integração por hora (combina)
    expect(r).toMatchObject({ primeiraVez: false, novas: 2, notificadas: 1 })
    expect(push.enviados[0].aviso.titulo).toBe('Integração Bling com loja')
    expect(push.enviados[0].aviso.url).toMatch(/^\/vaga\/\d+$/)

    const inscricoes = await db()`select endpoint from inscricao_push`
    expect(inscricoes.map((i) => i.endpoint)).toEqual(['https://push/celular'])

    const de_novo = await processarPagina(pagina(ITENS), push)
    expect(de_novo.novas).toBe(0)
    expect(push.enviados).toHaveLength(1)
  })

  it('muitas vagas novas viram um aviso só', async () => {
    await processarPagina(pagina(ITENS.slice(0, 1)))
    await salvarInscricao({ endpoint: 'https://push/celular', keys: { p256dh: 'a', auth: 'b' } })
    const push = pushFalso()
    const varias = Array.from({ length: 5 }, (_, i) => ({ ...ITENS[0], slug: `api-${i}`, title: `API número ${i}` }))
    await processarPagina(pagina(varias), push)
    expect(push.enviados).toHaveLength(1)
    expect(push.enviados[0].aviso.titulo).toBe('5 vagas novas que combinam com você')
  })

  it('tela de verificação vira erro registrado', async () => {
    const r = await processarPagina('<html><head><title>Just a moment...</title></head></html>')
    expect(r.erro).toContain('verificação')
    const [e] = await db()`select erro, fim from execucao_robo`
    expect(e.erro).toContain('verificação')
    expect(e.fim).not.toBeNull()
  })

  it('script do Cloudflare numa página normal não conta como verificação', async () => {
    const html = pagina(ITENS).replace('</html>', '<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script></html>')
    expect((await processarPagina(html)).erro).toBeNull()
  })

  it('página sem vagas vira erro', async () => {
    expect((await processarPagina('<html><title>Trabalhos</title></html>')).erro).toContain('Nenhuma vaga')
  })
})

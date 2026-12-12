import { describe, expect, it } from 'vitest'
import { extrairVagas, lerOrcamento, limparHtml, urlLista } from '../lib/workana.js'
import { HTML_CARTAO_REAL, HTML_CARTOES, HTML_COM_ATRIBUTO, JSON_DIRETO } from './exemplos.js'

describe('leitor da Workana', () => {
  it('lê o JSON embutido no atributo do componente', () => {
    const { vagas, fonte } = extrairVagas(HTML_COM_ATRIBUTO)
    expect(fonte).toBe('atributo')
    expect(vagas).toHaveLength(3)
    const v = vagas[0]
    expect(v).toMatchObject({
      slug: 'robo-whatsapp-loja',
      titulo: 'Robô de WhatsApp para loja',
      url: 'https://www.workana.com/job/robo-whatsapp-loja',
      orcamentoMin: 250,
      orcamentoMax: 500,
      moeda: 'USD',
      habilidades: ['Python', 'API'],
      pais: 'Brasil',
      propostas: 3,
      pagamentoVerificado: true,
    })
    expect(v.descricao).toBe('Preciso de um robô que responda clientes.\nIntegração com planilha.')
    expect(vagas[2].porHora).toBe(true)
  })

  it('lê resposta JSON pura', () => {
    const { vagas, fonte } = extrairVagas(JSON_DIRETO)
    expect(fonte).toBe('json')
    expect(vagas.map((v) => v.slug)).toEqual(['robo-whatsapp-loja', 'site-wordpress'])
  })

  it('lê os cartões do HTML quando não há JSON', () => {
    const { vagas, fonte } = extrairVagas(HTML_CARTOES)
    expect(fonte).toBe('cartoes')
    expect(vagas).toHaveLength(1)
    expect(vagas[0]).toMatchObject({
      slug: 'painel-react',
      titulo: 'Painel em React',
      moeda: 'BRL',
      orcamentoMin: 1000,
      orcamentoMax: 3000,
      habilidades: ['React', 'TypeScript'],
      propostas: 12,
    })
  })

  it('não inventa vaga em página vazia ou bloqueada', () => {
    expect(extrairVagas('<html><title>Just a moment...</title></html>')).toEqual({ vagas: [], fonte: 'nada' })
  })

  it('entende os formatos de orçamento', () => {
    expect(lerOrcamento('USD 15 - 45 / hora')).toEqual({ moeda: 'USD', min: 15, max: 45, porHora: true })
    expect(lerOrcamento('Menos de USD 50')).toEqual({ moeda: 'USD', min: null, max: 50, porHora: false })
    expect(lerOrcamento('Mais de USD 3.000')).toEqual({ moeda: 'USD', min: 3000, max: null, porHora: false })
    expect(lerOrcamento('USD 1,000 - 3,000')).toMatchObject({ min: 1000, max: 3000 })
    expect(lerOrcamento('R$ 1.500,50')).toMatchObject({ moeda: 'BRL', min: 1500.5, max: 1500.5 })
    expect(lerOrcamento(null)).toEqual({ moeda: null, min: null, max: null, porHora: false })
  })

  it('monta a URL da lista pública de TI', () => {
    expect(urlLista('pt', 1)).toBe('https://www.workana.com/jobs?category=it-programming&language=pt&publication=1d')
    expect(urlLista(['pt', 'en', 'es'], 1)).toBe('https://www.workana.com/jobs?category=it-programming&language=pt%2Cen%2Ces&publication=1d')
    expect(urlLista('es', 2)).toContain('page=2')
    expect(urlLista('pt', 1, ['it-programming', 'finance-management', 'xx'])).toBe('https://www.workana.com/jobs?category=it-programming%2Cfinance-management&language=pt&publication=1d')
  })

  it('usa o título inteiro do atributo e tira o "Ver mais detalhes"', () => {
    const corpo = JSON.stringify({ results: [{ slug: 'x', title: '<a href="/job/x"><span title="Chatbot com IA para atendimento de lojas">Chatbot com IA para atendim...</span></a>', description: 'Precisamos de um bot ... Ver mais detalhes' }] })
    const [v] = extrairVagas(corpo).vagas
    expect(v.titulo).toBe('Chatbot com IA para atendimento de lojas')
    expect(v.descricao).toBe('Precisamos de um bot…')
  })

  it('limpa HTML mantendo as quebras de linha', () => {
    expect(limparHtml('<p>Oi&nbsp;tudo</p><p>bem?</p>')).toBe('Oi tudo\nbem?')
  })
})

describe('cartão no formato real', () => {
  it('pega o título inteiro do atributo title e limpa o "Ver mais detalhes"', () => {
    const { vagas } = extrairVagas(HTML_CARTAO_REAL)
    expect(vagas).toHaveLength(1)
    expect(vagas[0].titulo).toBe('Engenheiro(a) Sênior de Qa (Sdet) para Automação de Testes - Inglês Avançado/Fluente')
    expect(vagas[0].descricao).not.toMatch(/Ver mais detalhes/)
    expect(vagas[0].habilidades).toEqual(['QA'])
  })
})

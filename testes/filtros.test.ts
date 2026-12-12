import { describe, expect, it } from 'vitest'
import { estimarPublicacao } from '../lib/texto.js'
import { avaliar, contem, FILTROS_PADRAO, precoBonito, sugerirPreco, validarFiltros } from '../lib/filtros.js'
import { linkClaude, montarPrompt, montarPromptOutraIA, montarPromptVarias } from '../lib/prompt.js'
import { extrairVagas } from '../lib/workana.js'
import { HTML_COM_ATRIBUTO } from './exemplos.js'

const [robo, wordpress, porHora] = extrairVagas(HTML_COM_ATRIBUTO).vagas

describe('filtros', () => {
  it('casa palavra inteira e ignora acento', () => {
    expect(contem('preciso de ia no sistema', 'IA')).toBe(true)
    expect(contem('entrega via correio', 'ia')).toBe(false)
    expect(contem('integracao com erp', 'integração')).toBe(true)
  })

  it('aceita vaga com palavra-chave e explica o motivo', () => {
    const a = avaliar(robo, FILTROS_PADRAO)
    expect(a.combina).toBe(true)
    expect(a.palavras).toEqual(expect.arrayContaining(['python', 'robô', 'whatsapp', 'planilha']))
  })

  it('palavra proibida derruba a vaga', () => {
    expect(avaliar(wordpress, FILTROS_PADRAO)).toMatchObject({ combina: false, motivo: 'Tem "wordpress"' })
  })

  it('orçamento mínimo em reais converte o dólar', () => {
    const f = { ...FILTROS_PADRAO, orcamentoMinimo: 2000, cotacaoDolar: 5 }
    expect(avaliar(robo, f).combina).toBe(true) // 500 USD = 2500
    expect(avaliar(robo, { ...f, orcamentoMinimo: 3000 }).motivo).toContain('Orçamento')
    expect(avaliar(porHora, { ...f, orcamentoMinimo: 100000 }).combina).toBe(true) // por hora não compara
    expect(avaliar(porHora, { ...f, aceitarPorHora: false }).motivo).toBe('É por hora')
  })

  it('limite de propostas', () => {
    expect(avaliar(robo, { ...FILTROS_PADRAO, maxPropostas: 2 }).motivo).toBe('Já tem 3 propostas')
  })

  it('sem palavras de inclusão, entra tudo que não for excluído', () => {
    expect(avaliar(porHora, { ...FILTROS_PADRAO, incluir: [] }).combina).toBe(true)
  })

  it('valida o que vem do app', () => {
    expect(validarFiltros({ ...FILTROS_PADRAO, incluir: [' python ', 'python', ''] })?.incluir).toEqual(['python'])
    expect(validarFiltros({ ...FILTROS_PADRAO, idiomas: ['xx'] })).toBeNull()
    expect(validarFiltros({ ...FILTROS_PADRAO, areas: ['xx'] })).toBeNull()
    const { areas: _sem, ...antigo } = FILTROS_PADRAO
    expect(validarFiltros(antigo)?.areas).toEqual(['it-programming', 'finance-management'])
    expect(validarFiltros({ ...FILTROS_PADRAO, orcamentoMinimo: -1 })).toBeNull()
    expect(validarFiltros(null)).toBeNull()
  })
})

describe('prompt', () => {
  it('leva perfil, dados da vaga, descrição e o pedido', () => {
    const p = montarPrompt(robo, 'Sou dev Python')
    expect(p).toContain('Sobre mim: Sou dev Python')
    expect(p).toContain('Título: Robô de WhatsApp para loja')
    expect(p).toContain('Orçamento: USD 250 - 500')
    expect(p).toContain('Preciso de um robô que responda clientes.')
    expect(p).toContain('anexo visual')
    expect(p).toContain('Sem links externos')
  })

  it('pedido para outra IA é completo e não depende do Claude', () => {
    const p = montarPromptOutraIA(robo, 'Sou dev Python', { valorHora: 50, cotacaoDolar: 5 })
    expect(p).toContain('Sou dev Python')
    expect(p).toContain('Preciso de um robô que responda clientes.')
    expect(p).toContain('Abraço,')
    expect(p).toContain('```html')
    expect(p).toContain('Meu preço')
    expect(p).not.toMatch(/conector|registrar_|skill|proposta_pt|campo mockups/)
  })

  it('várias vagas viram um prompt só, numeradas, com comparação', () => {
    const p = montarPromptVarias([robo, porHora], 'Sou dev')
    expect(p).toContain('Separei 2 vagas')
    expect(p).toContain('=== Vaga 1 ===\nTítulo: Robô de WhatsApp para loja')
    expect(p).toContain('=== Vaga 2 ===\nTítulo: Integração Bling com loja')
    expect(p).toContain('Compare as vagas')
    expect(montarPromptVarias([robo], 'x')).toBe(montarPrompt(robo, 'x'))
  })

  it('link do Claude corta texto grande', () => {
    const link = linkClaude('x'.repeat(10000), 100)
    expect(link.startsWith('https://claude.ai/new?q=')).toBe(true)
    expect(decodeURIComponent(link.split('q=')[1])).toContain('descrição cortada')
  })
})

describe('data de publicação', () => {
  const agora = new Date('2026-12-09T15:00:00Z') // 12h em Brasília
  it('entende os textos da lista', () => {
    expect(estimarPublicacao('Publicado: há 2 horas', agora)?.toISOString()).toBe('2026-12-09T13:00:00.000Z')
    expect(estimarPublicacao('há 15 minutos', agora)?.toISOString()).toBe('2026-12-09T14:45:00.000Z')
    expect(estimarPublicacao('há 2 dias', agora)?.toISOString()).toBe('2026-12-07T15:00:00.000Z')
    expect(estimarPublicacao('Ontem', agora)?.toISOString()).toBe('2026-12-09T02:59:00.000Z')
    expect(estimarPublicacao('hace una hora', agora)?.toISOString()).toBe('2026-12-09T14:00:00.000Z')
    expect(estimarPublicacao('Publicado: Hoje', agora)).toEqual(agora)
    expect(estimarPublicacao('qualquer coisa', agora)).toBeNull()
    expect(estimarPublicacao(null, agora)).toBeNull()
  })
})

describe('preço sugerido', () => {
  const f = { cotacaoDolar: 5.5, valorHora: 50 }
  it('usa o mínimo do cliente em reais e calcula as horas que cabem', () => {
    const p = sugerirPreco({ orcamentoMin: 250, orcamentoMax: 500, moeda: 'USD', porHora: false }, f)!
    expect(p.faixa).toEqual({ min: 1375, max: 2750 })
    expect(p.preco).toBe(1300)
    expect(p.recebe).toBe(1040)
    expect(p.horas).toBe(20)
  })
  it('em reais não converte; por hora devolve o valor da hora do cliente', () => {
    expect(sugerirPreco({ orcamentoMin: 800, orcamentoMax: null, moeda: 'BRL', porHora: false }, f)!.preco).toBe(800)
    const h = sugerirPreco({ orcamentoMin: 15, orcamentoMax: 45, moeda: 'USD', porHora: true }, f)!
    expect(h.preco).toBe(83)
    expect(h.horas).toBeNull()
  })
  it('preço bonito: arredonda para baixo em passos vendáveis', () => {
    expect([precoBonito(487), precoBonito(990), precoBonito(1375), precoBonito(7300), precoBonito(30)]).toEqual([450, 950, 1300, 7000, 50])
  })
  it('sem orçamento não sugere', () => {
    expect(sugerirPreco({ orcamentoMin: null, orcamentoMax: null, moeda: null, porHora: false }, f)).toBeNull()
  })
  it('o prompt traz o preço mas pede a proposta sem valor', () => {
    const p = montarPrompt({ ...robo, orcamentoMin: 100, orcamentoMax: 250, moeda: 'USD', porHora: false }, 'x', f)
    expect(p).toContain('vou cobrar R$ 550')
    expect(p).toContain('Recebo R$ 440')
    expect(p).toContain('cabem 8 horas')
    expect(p).toContain('Não coloque valor, prazo nem validade')
  })
})

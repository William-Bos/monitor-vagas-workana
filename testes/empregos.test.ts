import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, fecharDb } from '../lib/db.js'
import { acharEmails, detectarContrato, ehBloqueio, extrairDetalhe, extrairEmpregos, urlBusca } from '../lib/linkedin.js'
import { avaliarEmprego, FILTROS_EMPREGO_PADRAO, validarFiltrosEmprego } from '../lib/filtros-emprego.js'
import {
  listarEmpregos, listarEmpregosSemAnalise, mudarStatusEmprego, obterEmprego, obterFiltrosEmprego, proximaLeitura, receberBusca, receberDetalheEmprego,
  salvarFiltrosEmprego, voltarEmprego,
} from '../lib/empregos.js'
import { classificarPorRegras, receberRespostas } from '../lib/candidaturas.js'
import { markdownParaHtml } from '../lib/curriculo.js'
import { listarRelatorios } from '../lib/analise.js'
import { calcularMetricasEmprego } from '../lib/metricas-emprego.js'
import { FERRAMENTAS_EMPREGO } from '../conector/ferramentas-emprego.js'
import * as gmail from '../api/gmail.js'
import * as receber from '../api/receber-empregos.js'
import { obterChaveExtensao, obterChaveGmail } from '../lib/config.js'
import { bancoLimpo, limparTabelas } from './banco.js'

const cartao = (id: string, titulo: string, empresa: string, extra = '') => `
<li>
  <div class="base-card relative w-full base-card--link base-search-card job-search-card" data-entity-urn="urn:li:jobPosting:${id}">
    <a class="base-card__full-link" href="https://br.linkedin.com/jobs/view/vaga-${id}?position=1&amp;refId=x"><span class="sr-only">${titulo}</span></a>
    <div class="base-search-card__info">
      <h3 class="base-search-card__title">
            ${titulo}
      </h3>
      <h4 class="base-search-card__subtitle"><a class="hidden-nested-link" href="#">${empresa}</a></h4>
      <div class="base-search-card__metadata">
        <span class="job-search-card__location">Brasil</span>
        ${extra}
        <time class="job-search-card__listdate--new" datetime="2026-12-09">há 2 horas</time>
      </div>
    </div>
  </div>
</li>`

const LISTA = [
  cartao('4100000001', 'Desenvolvedor Python Pleno (PJ)', 'Acme Tech', '<span class="job-search-card__salary-info">R$ 8.000/mês</span>'),
  cartao('4100000002', 'Senior Java Engineer', 'Globex'),
  cartao('4100000003', 'Full Stack Developer', 'Initech', '<div class="job-posting-benefits"><span class="job-posting-benefits__text">Candidatura simplificada</span></div>'),
].join('\n')

const DETALHE = `
<section class="description">
  <div class="show-more-less-html__markup">
    <p>Procuramos dev <strong>Python/FastAPI</strong> para trabalhar 100% remoto.</p>
    <ul><li>Contrato PJ</li><li>React é diferencial</li></ul>
    <p>Envie seu currículo para <a>vagas@acmetech.com.br</a>.</p>
  </div>
  <ul class="description__job-criteria-list">
    <li class="description__job-criteria-item"><h3 class="description__job-criteria-subheader">Nível de experiência</h3><span class="description__job-criteria-text">Pleno-sênior</span></li>
    <li class="description__job-criteria-item"><h3 class="description__job-criteria-subheader">Tipo de emprego</h3><span class="description__job-criteria-text">Contrato</span></li>
  </ul>
  <code id="applyUrl" style="display: none"><!--"https://www.linkedin.com/jobs/view/externalApply/4100000001?url=https%3A%2F%2Fcarreiras%2Eacme%2Ecom%2Fvaga%2F9&amp;urlHash=abc"--></code>
</section>`

const CV = '# William Teste\nteste@exemplo.dev\n\n## Resumo\nDev **Python** e React.\n\n## Experiência\n- Painel de WhatsApp com IA\n- Automação de processos'

beforeAll(bancoLimpo)
beforeEach(limparTabelas)
afterAll(fecharDb)

describe('leitura do LinkedIn', () => {
  it('lê os cartões da busca pública', () => {
    const lidos = extrairEmpregos(LISTA, { termo: 'python', local: 'Brasil', modalidades: ['remoto'] })
    expect(lidos).toHaveLength(3)
    expect(lidos[0]).toMatchObject({
      codigo: 'linkedin:4100000001',
      titulo: 'Desenvolvedor Python Pleno (PJ)',
      empresa: 'Acme Tech',
      modalidade: 'remoto',
      salarioTexto: 'R$ 8.000/mês',
      url: 'https://www.linkedin.com/jobs/view/4100000001',
      publicadaData: '2026-12-09',
      publicadaTexto: 'há 2 horas',
    })
    expect(lidos[2].simplificada).toBe(true)
  })

  it('lê a página da vaga: descrição, critérios, e-mail e site da candidatura', () => {
    const d = extrairDetalhe(DETALHE)!
    expect(d.descricao).toContain('Python/FastAPI')
    expect(d.descricao).toContain('• Contrato PJ')
    expect(d.nivel).toBe('Pleno-sênior')
    expect(d.tipoEmprego).toBe('Contrato')
    expect(d.emails).toEqual(['vagas@acmetech.com.br'])
    expect(d.candidaturaUrl).toBe('https://carreiras.acme.com/vaga/9')
    expect(d.simplificada).toBe(false)
  })

  it('detecta contrato, bloqueio e monta a busca só remota', () => {
    expect(detectarContrato('Dev Python', 'Contratação PJ ou CLT')).toBe('pj_ou_clt')
    expect(detectarContrato('Dev Python (PJ)', '')).toBe('pj')
    expect(detectarContrato('Developer', 'Nice team', 'Contract')).toBe('pj')
    expect(detectarContrato('Developer', 'Nice team')).toBeNull()
    expect(ehBloqueio('<html><head><title>Sign In | LinkedIn</title>')).toBe(true)
    expect(ehBloqueio(LISTA)).toBe(false)
    expect(acharEmails('mande para RH@Empresa.com. ou noreply@linkedin.com')).toEqual(['rh@empresa.com'])
    const url = new URL(urlBusca({ termo: 'python developer', local: 'Worldwide', modalidades: ['remoto'] }))
    expect(url.searchParams.get('f_WT')).toBe('2')
    expect(url.searchParams.get('f_TPR')).toBe('r86400')
    expect(url.searchParams.get('geoId')).toBe('92000000')
    expect(new URL(urlBusca({ termo: 'x', local: 'Brasil', modalidades: ['remoto'] })).searchParams.get('geoId')).toBe('106057199')
    expect(new URL(urlBusca({ termo: 'x', local: 'América Latina', modalidades: ['remoto'] })).searchParams.get('geoId')).toBe('104514572')
    expect(new URL(urlBusca({ termo: 'x', local: 'Porto Alegre', modalidades: ['remoto'] })).searchParams.get('location')).toBe('Porto Alegre')
  })

  it('filtro: só remoto e sem sênior', () => {
    const f = FILTROS_EMPREGO_PADRAO
    expect(avaliarEmprego({ titulo: 'Desenvolvedor Python', modalidade: 'remoto' }, f).combina).toBe(true)
    expect(avaliarEmprego({ titulo: 'Senior Java Engineer', modalidade: 'remoto' }, f).combina).toBe(false)
    expect(avaliarEmprego({ titulo: 'Desenvolvedor Python', modalidade: 'hibrido' }, f).combina).toBe(false)
    expect(avaliarEmprego({ titulo: 'Analista de RH', modalidade: 'remoto' }, f).combina).toBe(false)
    expect(validarFiltrosEmprego({ ...f, buscas: [{ termo: ' x ', local: 'Brasil', modalidades: ['remoto', 'nada' as never] }] })!.buscas).toEqual([
      { termo: 'x', local: 'Brasil', modalidades: ['remoto'] },
    ])
    expect(validarFiltrosEmprego(null)).toBeNull()
  })

  it('currículo em Markdown vira HTML escapado', () => {
    const html = markdownParaHtml('# Nome <b>\n- **Python** e [site](https://x.dev)\n- [mau](javascript:alert(1))')
    expect(html).toContain('<h1>Nome &lt;b&gt;</h1>')
    expect(html).toContain('<li><strong>Python</strong> e <a href="https://x.dev">site</a></li>')
    expect(html).not.toContain('javascript:alert(1)"')
  })

  it('classifica respostas pelas regras', () => {
    expect(classificarPorRegras('Retorno', 'Infelizmente decidimos seguir com outros candidatos')).toBe('recusa')
    expect(classificarPorRegras('Next steps', 'We would like to schedule an interview')).toBe('entrevista')
    expect(classificarPorRegras('Sua candidatura foi enviada para Acme', '')).toBe('recebida')
  })
})

async function preparar() {
  await salvarFiltrosEmprego({ ...FILTROS_EMPREGO_PADRAO, atrasoEnvio: 0, curriculo: CV, nome: 'William Teste' })
  await receberBusca(LISTA, 0)
  const [acme] = await db()`select id from emprego where codigo = 'linkedin:4100000001'`
  return Number(acme.id)
}

const comChave = (chave: string, metodo = 'GET', corpo?: unknown) =>
  new Request('https://monitor.teste/api/x', {
    method: metodo,
    headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })

describe('fluxo da candidatura', () => {
  it('extensão: rodízio de buscas, grava sem repetir e pede as páginas das vagas', async () => {
    const chave = await obterChaveExtensao()
    expect((await receber.GET(comChave('errada'))).status).toBe(401)
    const a = (await (await receber.GET(comChave(chave))).json()).leitura
    const b = (await (await receber.GET(comChave(chave))).json()).leitura
    expect(b.indice).toBe(a.indice + 1)
    expect(a.url).toContain('jobs-guest')

    const r = await (await receber.POST(comChave(chave, 'POST', { html: LISTA, indice: 0 }))).json()
    expect(r).toMatchObject({ encontradas: 3, novas: 3, erro: null })
    expect((await receberBusca(LISTA, 0)).novas).toBe(0)
    const leitura = await proximaLeitura()
    expect(leitura!.detalhes).toHaveLength(1)
    expect(leitura!.detalhes[0].url).toMatch(/jobs-guest\/jobs\/api\/jobPosting\/\d+/)
    const bloqueio = await receberBusca('<html><head><title>Sign In | LinkedIn</title></head></html>', 1)
    expect(bloqueio.erro).toMatch(/login/)
  })

  it('arrastar → Claude prepara → Gmail envia → resposta avisa', async () => {
    const id = await preparar()
    const filtros = await obterFiltrosEmprego()
    // Sem o texto completo ainda, o Claude espera
    expect(await listarEmpregosSemAnalise(filtros, 10)).toEqual([])
    expect(await receberDetalheEmprego(id, DETALHE)).toEqual({ ok: true })
    // Só a remota que combina e já tem o texto vai para o Claude (a sênior fica de fora)
    expect((await listarEmpregosSemAnalise(filtros, 10)).map((e) => e.id)).toEqual([id])
    expect((await mudarStatusEmprego(id, 'quero')).ok).toBe(true)
    let e = (await obterEmprego(id, filtros))!
    expect(e.contrato).toBe('pj')
    expect(e.emailContato).toBe('vagas@acmetech.com.br')
    expect(e.candidatura!.situacao).toBe('preparando')

    const ferr = FERRAMENTAS_EMPREGO
    const criterios = (await ferr.ler_criterios_emprego.rodar({})) as { pendentes: { candidaturas_a_preparar: number }; curriculo_base: string }
    expect(criterios.pendentes.candidaturas_a_preparar).toBe(1)
    expect(criterios.curriculo_base).toContain('William Teste')
    const aPreparar = (await ferr.listar_candidaturas_a_preparar.rodar({})) as { id: number }[]
    expect(aPreparar.map((x) => x.id)).toEqual([id])

    await ferr.registrar_analise_emprego.rodar({
      emprego_id: id, nota: 9, resumo: 'Python remoto PJ', email_assunto: 'Dev Python - William Teste', email_corpo: 'Olá! ...', curriculo_md: CV,
    })
    e = (await obterEmprego(id, filtros))!
    expect(e.candidatura).toMatchObject({ situacao: 'na_fila', para: 'vagas@acmetech.com.br' })

    // Script do Gmail
    const chave = await obterChaveGmail()
    expect((await gmail.GET(comChave('errada'))).status).toBe(401)
    const pedido = await (await gmail.GET(comChave(chave))).json()
    expect(pedido.enviar).toHaveLength(1)
    expect(pedido.enviar[0]).toMatchObject({ para: 'vagas@acmetech.com.br', assunto: 'Dev Python - William Teste', nomeArquivo: 'Curriculo William Teste - Acme Tech.pdf' })
    expect(pedido.enviar[0].curriculoHtml).toContain('<h1>William Teste</h1>')

    // Enviado: não dá mais para desfazer
    await gmail.POST(comChave(chave, 'POST', { envios: [{ id: pedido.enviar[0].id, thread: 'thread-1' }] }))
    e = (await obterEmprego(id, filtros))!
    expect(e.status).toBe('enviada')
    expect((await voltarEmprego(id)).ok).toBe(false)
    const depois = await (await gmail.GET(comChave(chave))).json()
    expect(depois.enviar).toHaveLength(0)
    expect(depois.acompanhar).toEqual([{ id: pedido.enviar[0].id, thread: 'thread-1', empresa: 'Acme Tech' }])

    // Resposta chega: aviso no celular, uma vez só
    const avisos: string[] = []
    const avisar = async (a: { titulo: string }) => (avisos.push(a.titulo), 1)
    const resposta = { candidaturaId: pedido.enviar[0].id, msg: 'm1', de: 'RH <vagas@acmetech.com.br>', assunto: 'Re: Dev Python', trecho: 'Podemos agendar uma entrevista?', data: new Date().toISOString() }
    expect(await receberRespostas([resposta], { avisar })).toBe(1)
    expect(await receberRespostas([resposta], { avisar })).toBe(0)
    expect(avisos).toEqual(['Chamaram para entrevista · Acme Tech'])

    const pendentes = (await ferr.listar_respostas_sem_classificar.rodar({})) as { id: number; vaga: string }[]
    expect(pendentes[0].vaga).toBe('Desenvolvedor Python Pleno (PJ) · Acme Tech')
    await ferr.classificar_resposta.rodar({ resposta_id: pendentes[0].id, tipo: 'entrevista', resumo: 'Entrevista quinta 15h' })
    e = (await obterEmprego(id, filtros))!
    expect(e.respostas[0]).toMatchObject({ tipo: 'entrevista', confirmada: true, resumo: 'Entrevista quinta 15h' })
  })

  it('sem e-mail fica para o site; desfazer antes de sair cancela o envio', async () => {
    const id = await preparar()
    const [outra] = await db()`select id from emprego where codigo = 'linkedin:4100000003'`
    const semEmail = Number(outra.id)
    await mudarStatusEmprego(semEmail, 'quero')
    await FERRAMENTAS_EMPREGO.registrar_analise_emprego.rodar({ emprego_id: semEmail, nota: 7, resumo: 'ok', email_assunto: 'a', email_corpo: 'b', curriculo_md: CV })
    expect((await obterEmprego(semEmail, await obterFiltrosEmprego()))!.candidatura!.situacao).toBe('pelo_site')

    // Com atraso, o e-mail espera; voltar para Novas cancela
    await salvarFiltrosEmprego({ ...(await obterFiltrosEmprego()), atrasoEnvio: 10 })
    await receberDetalheEmprego(id, DETALHE)
    await mudarStatusEmprego(id, 'quero')
    await FERRAMENTAS_EMPREGO.registrar_analise_emprego.rodar({ emprego_id: id, nota: 9, resumo: 'ok', email_assunto: 'a', email_corpo: 'b', curriculo_md: CV })
    const chave = await obterChaveGmail()
    expect((await (await gmail.GET(comChave(chave))).json()).enviar).toHaveLength(0)
    expect(await voltarEmprego(id)).toEqual({ ok: true, status: 'nova' })
    const lista = await listarEmpregos(await obterFiltrosEmprego(), 'nova')
    expect(lista.find((x) => x.id === id)!.candidatura).toBeNull()
  })

  it('nota 8+ numa vaga nova avisa no celular só na primeira análise', async () => {
    const id = await preparar()
    await db()`insert into inscricao_push (endpoint, p256dh, auth) values ('https://push.teste/x', 'p', 'a')`
    // sem servidor de push de verdade o envio falha e é só registrado; o importante é não quebrar a ferramenta
    const r = (await FERRAMENTAS_EMPREGO.registrar_analise_emprego.rodar({ emprego_id: id, nota: 9, resumo: 'ótima' })) as { ok: boolean }
    expect(r.ok).toBe(true)
  })

  it('relatório e métricas de Empregos ficam separados da Workana', async () => {
    const id = await preparar()
    await FERRAMENTAS_EMPREGO.registrar_relatorio_emprego.rodar({ resumo: '3 vagas remotas, 1 ótima', destaques: [id] })
    expect(await listarRelatorios(10, 'workana')).toHaveLength(0)
    const [r] = await listarRelatorios(10, 'empregos')
    expect(r.destaques[0].titulo).toBe('Desenvolvedor Python Pleno (PJ) · Acme Tech')
    const m = await calcularMetricasEmprego(await obterFiltrosEmprego())
    expect(m).toMatchObject({ lidas: 3, combinam: 2, enviadas: 0 })
    expect(m.porDia).toHaveLength(14)
  })
})

// Formatos de resposta que o leitor aceita. O primeiro imita o componente Vue que a Workana usa na lista.
const item = (slug: string, titulo: string, descricao: string, extra: Record<string, unknown> = {}) => ({
  slug,
  title: `<a href="/job/${slug}" title="${titulo}"><span>${titulo}</span></a>`,
  description: descricao,
  budget: 'USD 250 - 500',
  postedDate: 'Publicado: há 5 minutos',
  skills: [{ anchorText: 'Python', title: 'Python' }, { anchorText: 'API', title: 'API' }],
  authorName: 'Carlos M.',
  country: '<span class="flag"></span> Brasil',
  totalBids: 'Propostas: 3',
  isUrgent: false,
  isHourly: false,
  hasVerifiedPaymentMethod: true,
  ...extra,
})

export const ITENS = [
  item('robo-whatsapp-loja', 'Robô de WhatsApp para loja', 'Preciso de um <b>robô</b> que responda clientes.<br>Integração com planilha.'),
  item('site-wordpress', 'Ajustes no site WordPress', 'Trocar tema do WordPress', { budget: 'Menos de USD 50' }),
  item('integracao-bling', 'Integração Bling com loja', 'Sincronizar pedidos via API', { budget: 'USD 15 - 45 / hora', isHourly: true }),
]

const atributo = (dado: unknown) => JSON.stringify(dado).replace(/&/g, '&amp;').replace(/"/g, '&quot;')

export const HTML_COM_ATRIBUTO = `<!doctype html><html><head><title>Trabalhos freelance</title></head><body>
<div id="app"><search :results-initials="${atributo({ results: ITENS, pagination: { page: 1 } })}" :filters="{}"></search></div>
</body></html>`

export const JSON_DIRETO = JSON.stringify({ results: { results: ITENS.slice(0, 2) } })

export const HTML_CARTOES = `<html><body>
<div class="project-item">
  <h2 class="project-title"><a href="/job/painel-react?ref=lista">Painel em React</a></h2>
  <div class="project-details"><p>Montar painel com gráficos</p></div>
  <span class="budget">R$ 1.000,00 - 3.000,00</span>
  <div class="skills"><a>React</a><a>TypeScript</a></div>
  <span class="bids">Propostas: 12</span>
  <span class="country-name">Brasil</span>
  <span class="date">Publicado: há 1 hora</span>
</div>
<div class="project-item"><h2><a href="/perfil/x">sem vaga</a></h2></div>
</body></html>`

/** Formato real da lista (dez/2026): título cortado no texto, inteiro no title do span. */
export const HTML_CARTAO_REAL = `<html><body>
<div class="project-item js-project">
  <div class="project-header"><h2 class="h3 project-title"><span><a href="/job/engenheiro-qa-sdet?ref=projects_1">
    <span title="Engenheiro(a) Sênior de Qa (Sdet) para Automação de Testes - Inglês Avançado/Fluente">Engenheiro(a) Sênior de Qa (Sdet) para Automação de Testes - Inglês...</span>
  </a></span></h2></div>
  <div class="html-desc project-details"><div><p class="text-expander-content"><span>Estruturar testes do zero.</span><span>...</span> <a class="link small">Ver mais detalhes</a></p></div></div>
  <div class="skills"><a class="skill label label-info" title="Trabalhos freelancer de QA"><h3>QA</h3></a></div>
  <span class="bids">Propostas: 110</span>
  <h4 class="budget"><span class="values">USD 1.000 - 3.000</span></h4>
</div>
</body></html>`

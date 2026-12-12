import type { Filtros, VagaExtraida } from './tipos.js'
import { sugerirPreco } from './filtros.js'

type Preco = Pick<Filtros, 'valorHora' | 'cotacaoDolar'>

const reais = (n: number) => `R$ ${n.toLocaleString('pt-BR')}`

/** Linha com o preço que o William vai cobrar (mínimo do cliente) e quantas horas isso paga. */
function linhaPreco(vaga: VagaExtraida, preco?: Preco): string | null {
  if (!preco) return null
  const p = sugerirPreco(vaga, preco)
  const taxa = 'A Workana fica com 20% do valor.'
  if (!p) return `Meu preço: minha hora vale ${reais(preco.valorHora)} líquida. ${taxa} O cliente não informou orçamento: sugira um valor = horas × ${preco.valorHora} ÷ 0,8, fechado num número redondo e vendável.`
  if (p.porHora) return `Meu preço: vou cobrar ${reais(p.preco)} por hora (o mínimo que o cliente ofereceu). ${taxa}`
  return `Meu preço: vou cobrar ${reais(p.preco)} (o mínimo do cliente, em reais, arredondado para um número bonito). ${taxa} Recebo ${reais(p.recebe)}; minha hora vale ${reais(preco.valorHora)}, então cabem ${p.horas} horas: ajuste o escopo para caber nisso e deixe o resto como fase 2. Se mudar o valor, feche sempre num número redondo e vendável.`
}

/** Projetos reais do portfólio do William: a única "prova" que a proposta pode citar. */
export const PORTFOLIO =
  'Projetos que eu já fiz (só cite estes, do jeito que são): ' +
  '(a) atendente de WhatsApp com IA para clínica: responde dúvidas com base de conhecimento, marca consulta pela agenda, passa para a equipe humana com filas e painel de atendimento (Python/FastAPI, React, PostgreSQL); ' +
  '(b) automatizador de tarefas: robôs que entram em portais e sistemas antigos, preenchem formulários, baixam e geram planilhas, com agenda e reprocessamento de erros (Playwright, Python); ' +
  '(c) landing pages para clínica de fisioterapia, contabilidade e ar-condicionado, cada uma com uma ferramenta que funciona (calculadora, simulador) e botão para o WhatsApp; ' +
  '(d) monitor de vagas: extensão do Chrome que lê um site, grava num banco e avisa no celular, com app instalável e análise por IA (TypeScript, React, PostgreSQL).'

/** Formato da proposta: o mesmo no prompt copiado e nas propostas que o Claude grava pelo conector. */
/**
 * Vagas de Finanças e Administração (e Suporte Administrativo, se ligado nos Ajustes).
 * Vai em ler_criterios mesmo quando os critérios salvos no app são antigos.
 */
export const OUTRAS_AREAS =
  'Além de TI, o vigia lê Finanças e Administração. Reputação na Workana é uma só, então trabalho dessas áreas bem feito ajuda nas vagas de TI. ' +
  'NÃO descarte só por não ser programação. Dá nota boa (7+) quando ele consegue entregar: planilhas e modelos no Excel/Google Sheets (fórmulas, macros/VBA, Apps Script), ' +
  'dashboards e relatórios (Power BI, Looker Studio), controle financeiro, fluxo de caixa, DRE gerencial e conciliação feitos em planilha ou sistema, ' +
  'automação de processos administrativos (rotinas, integrações, robôs), organização de dados/bases, consultas SQL e aulas/mentoria de Excel, SQL ou Power BI. ' +
  'Dá nota baixa: contabilidade que exige CRC, imposto/folha/fiscal com responsabilidade legal, consultoria financeira ou de investimentos, ' +
  'assistente virtual, atendimento, digitação/data entry pura, telemarketing e vagas de vários meses em tempo integral. ' +
  'Nessas vagas o anexo costuma ser um exemplo da planilha ou do dashboard pronto (com dados fictícios), não tela de site.'

export const FORMATO_PROPOSTA =
  'Formato da proposta (em português do Brasil, tom de conversa): ' +
  '(1) abra com um cumprimento simples, por exemplo "Olá, tudo bem? Bom dia!" (bom dia, boa tarde ou boa noite pela hora de Brasília); ' +
  '(2) logo depois, o projeto real da lista de portfólio mais próximo da vaga, por exemplo "Já trabalhei com algo bem parecido: montei ...", em uma ou duas frases do que ele resolve; ' +
  'NUNCA comece com "Vi que vocês...", "Entendi que..." ou repetindo o pedido do cliente, porque ele já sabe o que pediu; ' +
  '(3) como eu faria, em 2 ou 3 passos numerados, simples e sem jargão; ' +
  '(4) termine com UMA pergunta só, específica do projeto dele, que dê vontade de responder, por exemplo "Hoje, quando a mensagem chega fora do horário, alguém responde ou o cliente fica esperando até o outro dia?"; nada de lista de perguntas nem "faz sentido?"; ' +
  '(5) feche com "Abraço," e "William" em linhas separadas. ' +
  'REGRAS: ' +
  'no máximo 10 a 12 linhas no total, frases curtas; ' +
  'fale do resultado para o cliente, não de tecnologia: cite no máximo 2 ou 3 tecnologias e só se fizer sentido para ele; ' +
  'nunca comece por uma fraqueza (ex.: "ainda não fiz isso"): sem experiência direta, comece pelo projeto mais próximo e pela lógica em comum; ' +
  'nunca invente resultados, clientes, números ou depoimentos: use [colchetes] para o que o William precisa preencher; ' +
  'nada de frases genéricas como "entrego uma primeira versão logo" ou "fico à disposição"; ' +
  'nunca fale em protótipo, MVP, primeira versão ou versão completa; ' +
  'NÃO prometa ajustes, revisões, suporte ou garantia inclusos; ' +
  'prazo mínimo de 5 dias, sempre, e escrito com a unidade ("10 dias", nunca só "10"); ' +
  'projetos com hardware, pagamento ou integração externa têm risco maior: não sugira prazo nem preço baixo demais. ' +
  'Sem links externos nem contato fora da Workana, porque as regras proíbem. ' +
  'Se a vaga estiver em espanhol, escreva em espanhol (inglês se for em inglês), no mesmo formato, e mande em proposta_pt a mesma proposta em português para o William ler.'

/** Que anexos (imagens) vão junto com a proposta e como fazê-los. */
export const COMO_FAZER_MOCKUP = [
  'ANEXOS DA PROPOSTA (campo mockups): 1 a 3 imagens que provem que você entendeu ESTE problema. Nem toda vaga pede tela de sistema ou site.',
  '1. PRIMEIRO decida o tipo de anexo pelo que o cliente vai receber, e diga o tipo no título:',
  '   • Configuração/integração/automação (CRM, uChat, n8n, Zapier, API, WhatsApp, planilhas, rastreamento de leads, tags): DIAGRAMA DO FLUXO ' +
    '(de onde vem o dado → cada etapa/gatilho → onde chega, com os nomes reais das ferramentas que o cliente citou) e/ou a ESTRUTURA proposta ' +
    '(tags, campos, etapas do funil, tabelas, eventos), com exemplos reais do negócio dele.',
  '   • Relatório, dashboard, planilha, BI, extração de dados: o EXEMPLO DA SAÍDA pronta (o relatório/planilha/PDF como ele vai receber, preenchido, com título, período, totais e gráfico).',
  '   • Correção, análise, consultoria, migração, otimização, problema técnico: DIAGNÓSTICO VISUAL (o que provavelmente está errado, causa → solução, riscos) e PLANO DE ETAPAS com entregas.',
  '   • Site, landing page, app, sistema com tela: MOCKUP da tela. Só aqui mockup de tela é o anexo principal.',
  '   Misture quando fizer sentido (ex.: fluxo + exemplo da saída). Nunca faça tela de painel genérica para uma vaga que não é de sistema.',
  '2. Técnica: cada imagem é um HTML completo e autocontido (CSS dentro de <style>, sem <script>, sem imagens, fontes ou links externos; ícones com CSS, SVG embutido ou caracteres simples). ' +
    'formato "desktop" = 1280x800 px, "celular" = 390x844 px: o conteúdo cabe exatamente nesse tamanho (html,body com essa largura e altura, overflow hidden). ' +
    'Diagramas, estruturas, diagnósticos e relatórios quase sempre em "desktop".',
  '3. Nível de acabamento: tem que fazer o cliente PARAR e olhar, nada de "mais um template". Faça com calma; vale mais 1 imagem excelente do que 3 corridas. ' +
    'Pense antes: qual é a mensagem principal, o que o olho vê primeiro, qual é o detalhe que mostra que você entendeu o caso dele. ' +
    'Visual de produto/consultoria premium: grade alinhada, espaçamento generoso (múltiplos de 8 px), hierarquia forte (título com o resultado, números grandes, texto secundário em cinza), ' +
    'system-ui com pesos variados, uma cor de destaque ligada ao ramo do cliente + no máximo uma de apoio, fundo claro, cantos e sombras consistentes. ' +
    'Diagramas com caixas e setas em SVG limpas, etapas numeradas e legendas curtas. Mockup de tela com um elemento marcante (um número de resultado, um gráfico, um estado "antes → depois").',
  '4. Conteúdo: dados e nomes realistas do negócio dele (produtos, cidades, valores plausíveis, no idioma da vaga), com números que batem entre si. Nada de lorem ipsum, gradiente roxo, emoji ou selo "mockup/demo".',
  '5. Antes de gravar, abra cada imagem num navegador no tamanho certo e confira se nada ficou cortado, sobrando, sobreposto ou desalinhado; corrija e confira de novo.',
].join('\n')

const SEM_VALOR_NA_PROPOSTA =
  'Não coloque valor, prazo nem validade no texto da proposta (eu preencho isso nos campos da Workana). ' +
  'Depois da proposta, me diga separado: valor, prazo (mínimo 5 dias, escrito com a unidade, ex.: "10 dias") e quantas horas o escopo leva.'

function blocoVaga(vaga: VagaExtraida, preco?: Preco): (string | null)[] {
  return [
    `Título: ${vaga.titulo}`,
    `Orçamento: ${vaga.orcamentoTexto ?? 'não informado'}${vaga.porHora ? ' (por hora)' : ''}`,
    vaga.propostas != null ? `Propostas até agora: ${vaga.propostas}` : null,
    vaga.pais ? `Cliente: ${vaga.pais}` : null,
    vaga.habilidades.length ? `Habilidades pedidas: ${vaga.habilidades.join(', ')}` : null,
    `Link: ${vaga.url}`,
    linhaPreco(vaga, preco),
    'Descrição do cliente:',
    '"""',
    vaga.descricao.trim() || '(sem descrição na lista; veja o link)',
    '"""',
  ]
}

/** Prompt com várias vagas de uma vez: o Claude compara, escolhe e monta as propostas. */
export function montarPromptVarias(vagas: VagaExtraida[], perfil: string, preco?: Preco): string {
  if (vagas.length === 1) return montarPrompt(vagas[0], perfil, preco)
  const linhas: (string | null)[] = [
    `Separei ${vagas.length} vagas da Workana e quero mandar propostas. Use a skill proposta-workana se ela estiver disponível.`,
    '',
    perfil ? `Sobre mim: ${perfil}` : null,
    perfil ? '' : null,
  ]
  vagas.forEach((v, i) => linhas.push(`=== Vaga ${i + 1} ===`, ...blocoVaga(v, preco), ''))
  linhas.push(
    'Me ajude assim:',
    '1. Compare as vagas numa tabela: o que o cliente precisa, o quanto combina comigo, concorrência, valor e riscos. Diga em qual eu deveria focar primeiro.',
    '2. Para cada vaga, monte um anexo visual que prove que você entendeu o problema: tela se for site/sistema; senão diagrama do fluxo, estrutura proposta, diagnóstico com plano ou exemplo da saída.',
    '3. Para cada vaga, escreva a proposta para eu colar na Workana. ' + PORTFOLIO + ' ' + FORMATO_PROPOSTA + ' ' + SEM_VALOR_NA_PROPOSTA,
  )
  return linhas.filter((l) => l !== null).join('\n')
}

/** Texto pronto para colar numa conversa com o Claude. */
export function montarPrompt(vaga: VagaExtraida, perfil: string, preco?: Preco): string {
  const linhas = [
    'Encontrei esta vaga na Workana e quero mandar uma proposta. Use a skill proposta-workana se ela estiver disponível.',
    '',
    perfil ? `Sobre mim: ${perfil}` : null,
    perfil ? '' : null,
    `Título: ${vaga.titulo}`,
    `Orçamento: ${vaga.orcamentoTexto ?? 'não informado'}${vaga.porHora ? ' (por hora)' : ''}`,
    vaga.propostas != null ? `Propostas até agora: ${vaga.propostas}` : null,
    vaga.pais ? `Cliente: ${vaga.pais}` : null,
    vaga.habilidades.length ? `Habilidades pedidas: ${vaga.habilidades.join(', ')}` : null,
    `Link: ${vaga.url}`,
    linhaPreco(vaga, preco),
    '',
    'Descrição do cliente:',
    '"""',
    vaga.descricao.trim(),
    '"""',
    '',
    'Me ajude assim:',
    '1. Resuma em 3 linhas o que o cliente realmente precisa e o que ficou em aberto.',
    '2. Monte um anexo visual que prove que você entendeu o problema: tela se for site/sistema; senão diagrama do fluxo, estrutura proposta, diagnóstico com plano ou exemplo da saída.',
    '3. Escreva a proposta para eu colar na Workana. ' + PORTFOLIO + ' ' + FORMATO_PROPOSTA + ' ' + SEM_VALOR_NA_PROPOSTA,
  ]
  return linhas.filter((l) => l !== null).join('\n')
}

/** Link que abre o Claude já com o prompt (cortado se ficar grande demais para um link). */
export function linkClaude(prompt: string, limite = 6000): string {
  const texto = prompt.length > limite ? prompt.slice(0, limite) + '\n[descrição cortada, veja o link da vaga]' : prompt
  return `https://claude.ai/new?q=${encodeURIComponent(texto)}`
}

/** Pedido curto para colar em qualquer Claude (no Chrome, no app ou no celular): ele faz as propostas da fila. */
export const PEDIDO_FILA =
  'Faça as propostas da fila das minhas vagas da Workana. Use o conector "Vagas Workana": chame ler_criterios, depois listar_propostas_a_fazer ' +
  '(a fila vem primeiro) e, para cada vaga, escreva a proposta (formato_da_proposta + portfolio), faça os anexos (como_fazer_mockup: escolha o tipo pela vaga; nem sempre é tela) e grave com ' +
  'registrar_proposta. Siga as regras que ler_criterios mandar. Quando terminar, chame listar_propostas_a_fazer de novo e continue até não sobrar nenhuma da fila.'

/** Pedido de UMA vaga, para abrir num Claude separado (cada vaga no seu chat, todas ao mesmo tempo). */
export const pedidoDaVaga = (id: number, titulo: string) =>
  `Faça a proposta da vaga ${id} da Workana ("${titulo.slice(0, 80)}"). Use o conector "Vagas Workana": chame ler_criterios, depois ` +
  `listar_propostas_a_fazer com vaga_id ${id}; escreva a proposta (formato_da_proposta + portfolio), faça os anexos (como_fazer_mockup: escolha o tipo pela vaga; nem sempre é tela) e grave com registrar_proposta. Siga as regras que ler_criterios mandar.`

/**
 * Super prompt do envio com IA: colar no Claude do Chrome (extensão Claude in Chrome, no PC em que ele está logado na Workana).
 * O Claude preenche cada proposta e PARA antes de enviar: quem clica Enviar é o William.
 */
export const PEDIDO_ENVIO = [
  'Preencha na Workana as propostas da minha fila de envio. Use o conector "Vagas Workana" e o Chrome (Claude in Chrome).',
  '',
  '1. Chame listar_envios. Cada item traz url_workana, proposta (texto pronto, no idioma do cliente), prazo_dias e imagens (links das telas).',
  '2. Para cada item, um de cada vez, numa aba nova:',
  '   a. Abra url_workana. Se aparecer login, verificação ou captcha, pare e me avise (não tente passar).',
  '   b. Clique no botão de fazer/enviar proposta da vaga para abrir o formulário.',
  '   c. Cole o texto de proposta inteiro no campo da proposta, sem mudar nada.',
  '   d. Valor: NÃO preencha o campo de valor, eu preencho. Deixe como estiver e siga.',
  '   e. Prazo: prazo_dias (em dias). Se pedir horas, preencha as horas estimadas que fizerem sentido com o prazo e me diga.',
  '   f. Imagens: anexe cada uma no campo de arquivos da proposta. Os links abrem de qualquer site, então rode JavaScript na própria aba da Workana: ' +
    'para cada imagem, fetch(url) → blob → new File([blob], nome, {type: "image/png"}); junte os arquivos num DataTransfer, coloque em input[type=file].files ' +
    'e dispare o evento change (e input). Confira na tela que os anexos apareceram. Se não der, siga sem elas e me diga quais faltaram.',
  '   g. Responda as perguntas extras do formulário só se a resposta estiver na proposta; se não, deixe em branco e me avise.',
  '   h. Habilidades (até 5): escolha, entre as que a Workana oferece no campo "Pesquisar habilidade", as que mais combinam com a vaga e com o que a proposta promete. ' +
    'Prefira as que aparecem no pedido do cliente. Não escolha habilidade que a proposta não usa.',
  '   i. "Destaque seus projetos" (até 3): marque os projetos do portfólio mais parecidos com a vaga: ' +
    'atendimento/WhatsApp/IA/chatbot/CRM → "Central de atendimento no WhatsApp com IA"; ' +
    'automação, robô, RPA, planilhas, integração entre sistemas, raspagem de dados → "Robôs que automatizam tarefas repetitivas"; ' +
    'site, landing page, WordPress, página de vendas → as landing pages, a do nicho mais próximo primeiro (ar-condicionado/serviços, clínica/saúde = fisioterapia, escritório/finanças = contabilidade). ' +
    'Sistema web/painel sem projeto igual: a Central de atendimento (mostra painel) e os Robôs. Marque pelo menos 1, no máximo 3.',
  '   j. NÃO clique em Enviar. Deixe a aba aberta com tudo preenchido e chame marcar_preenchida com o vaga_id.',
  '3. No fim, me mande a lista: vaga, valor sugerido (valor_reais, só para eu ver), prazo, habilidades e projetos marcados, o que ficou faltando e o link de cada aba. Eu confiro e clico em Enviar.',
  '4. Quando eu disser que enviei uma, chame marcar_enviada com o vaga_id dela.',
].join('\n')

/** Pedido para o Claude dar nota às vagas novas (agora é manual: o William toca no botão quando quiser). */
export const PEDIDO_ANALISE = [
  'Analise as vagas novas da Workana. Use o conector "Vagas Workana" e escreva em português do Brasil.',
  '1. Chame ler_criterios. As regras que ela devolver valem mais que este texto. Guarde o horário de ultimo_relatorio.',
  '2. Chame listar_vagas_sem_analise (limite 25).',
  '3. Para cada vaga, chame registrar_analise com textos CURTOS em tópicos: nota 0–10 pelos critérios; resumo (uma frase com o porquê); ' +
    'pontos_bons e pontos_ruins (1 a 4 cada); perguntas (2 a 3) e solucao (1–2 frases); etiquetas curtas; tipo, esforco_horas e preco_sugerido_reais; ' +
    'titulo_pt, descricao_pt e idioma_original quando a vaga não estiver em português. Não faça proposta aqui.',
  '4. Se sobrar vaga sem análise, chame listar_vagas_sem_analise de novo e continue.',
  '5. No fim, chame registrar_relatorio com inicio = ultimo_relatorio, um resumo curto e os destaques (ids com nota 8+, da melhor para a pior), e me diga quais valem a pena.',
].join('\n')

/**
 * Pedido completo para colar em OUTRA IA (ChatGPT, Gemini...) quando acabar o limite do Claude:
 * não depende de conector nem de skill; leva a vaga inteira, perfil, portfólio, regras, preço e o formato da resposta.
 */
export function montarPromptOutraIA(
  vaga: VagaExtraida & { descricaoCompleta?: boolean; analise?: { resumo: string; pontosBons: string[]; pontosRuins: string[]; solucao: string | null } | null },
  perfil: string,
  preco?: Preco,
): string {
  const a = vaga.analise
  const formato = FORMATO_PROPOSTA.replace(
    'e mande em proposta_pt a mesma proposta em português para o William ler',
    'e depois dela escreva a mesma proposta traduzida para o português, só para eu ler',
  )
  const linhas: (string | null)[] = [
    'Você vai me ajudar a mandar uma proposta para uma vaga de freelancer na Workana. Leia tudo antes de responder e siga as regras à risca.',
    '',
    '## Sobre mim',
    perfil || 'Sou o William, desenvolvedor freelancer (automação, integrações, WhatsApp com IA, sites e sistemas web).',
    PORTFOLIO,
    '',
    '## A vaga',
    ...blocoVaga(vaga, preco),
    vaga.descricaoCompleta === false ? '(Essa é só a prévia da descrição; o texto completo está no link.)' : null,
    a ? '' : null,
    a ? '## O que eu já sei dessa vaga' : null,
    a ? `Resumo: ${a.resumo}` : null,
    a && a.pontosBons.length ? `Pontos bons: ${a.pontosBons.join('; ')}` : null,
    a && a.pontosRuins.length ? `Pontos de atenção: ${a.pontosRuins.join('; ')}` : null,
    a?.solucao ? `Ideia de solução: ${a.solucao}` : null,
    '',
    '## Regras da proposta',
    formato,
    '',
    '## Regras dos anexos (imagens que vão junto com a proposta)',
    COMO_FAZER_MOCKUP.replace(' (campo mockups)', ''),
    'Entregue cada anexo como um bloco de código HTML completo (```html ... ```), que eu abro no navegador no tamanho indicado e salvo como imagem.',
    '',
    '## O que eu quero de volta, nesta ordem',
    '1. Em 3 linhas: o que o cliente realmente precisa e o que ficou em aberto.',
    '2. A proposta pronta para colar (só o texto, sem valor, prazo nem validade). Se a vaga não for em português, a versão em português logo depois.',
    '3. Separado, só para mim: valor sugerido em reais (número redondo, pela regra de preço acima), prazo em dias (mínimo 5) e horas estimadas, com uma linha explicando a conta.',
    '4. Até 5 habilidades da Workana que combinam com a vaga e qual dos meus projetos do portfólio destacar (até 3).',
    '5. Os anexos: diga qual tipo escolheu e por quê em uma frase, e mande o HTML de cada um.',
  ]
  return linhas.filter((l) => l !== null).join('\n')
}

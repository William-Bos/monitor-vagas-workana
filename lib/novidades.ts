import { db } from './db.js'
import { avisarTodos, type Enviar } from './push.js'

/**
 * O que mudou no app, da mais nova para a mais antiga.
 * A cada versão publicada com uma novidade nova no topo, o servidor avisa no celular uma vez só
 * e o app mostra um aviso no topo da lista até você fechar.
 */
export interface Novidade {
  id: string
  data: string
  titulo: string
  itens: string[]
}

export const NOVIDADES: Novidade[] = [
  {
    id: '2026-12-12-financas-adm',
    data: '2026-12-12',
    titulo: 'Vagas de Finanças e Administração',
    itens: [
      'O vigia agora lê também a área Finanças e Administração da Workana, junto com TI (na mesma olhada, sem ler mais vezes).',
      'Nos Ajustes tem "Áreas da Workana" para ligar ou desligar cada área (Suporte Administrativo também, desligado por padrão).',
      'O Claude dá nota boa para planilhas, dashboards, relatórios financeiros, automação de processos e aulas de Excel/SQL, e nota baixa para contabilidade com CRC e digitação pura.',
    ],
  },
  {
    id: '2026-12-10-outra-ia',
    data: '2026-12-10',
    titulo: 'Plano B quando acabar o limite do Claude',
    itens: [
      'Na vaga (e na proposta que ainda não saiu) tem o botão "Copiar pedido para outra IA".',
      'Ele copia tudo num texto só: a vaga, seu perfil e portfólio, as regras da proposta, o preço e o tipo de anexo. Cole no ChatGPT ou no Gemini.',
      'A resposta vem com a proposta, o valor, o prazo e as horas separados, as habilidades e os anexos em HTML.',
    ],
  },
  {
    id: '2026-12-10-anexos-pela-vaga',
    data: '2026-12-10',
    titulo: 'Anexos escolhidos pela vaga',
    itens: [
      'O Claude não faz mais tela de site para tudo: escolhe o anexo pelo que o cliente precisa.',
      'Integração ou automação: diagrama do fluxo e estrutura (tags, campos, etapas). Relatório: exemplo da saída pronta. Correção ou consultoria: diagnóstico com plano.',
      'Quando for tela, com acabamento de produto premium e um detalhe que chame atenção.',
    ],
  },
  {
    id: '2026-12-10-analise-manual',
    data: '2026-12-10',
    titulo: 'Análise e propostas quando você pedir',
    itens: [
      'O Claude não roda mais sozinho de hora em hora.',
      'Em Novas, toque em "Pedir análise ao Claude": ele dá nota a todas as vagas sem análise.',
      'Vaga em Interessa sem proposta (ou com pedido de outra versão) tem o botão "Fazer a proposta no Claude".',
    ],
  },
  {
    id: '2026-12-10-voce-recebe-mockups',
    data: '2026-12-10',
    titulo: 'Quanto você recebe e mockups mais caprichados',
    itens: [
      'Toda proposta mostra "Você recebe R$ X" (já sem os 20% da Workana), na lista e em destaque dentro da proposta.',
      'O envio com IA não preenche mais o valor: esse campo fica com você.',
      'O Claude faz os mockups com mais calma e acabamento, e em vaga de relatório ou planilha mostra um exemplo da saída pronta.',
    ],
  },
  {
    id: '2026-12-10-envio-com-ia',
    data: '2026-12-10',
    titulo: 'Envio com IA',
    itens: [
      'Na etapa Propostas, toque em "Mandar as prontas para o envio com IA" e depois em "Copiar super prompt".',
      'Cole no Claude do Chrome, no PC logado na Workana: ele abre cada vaga e preenche texto, valor, prazo e imagens.',
      'Ele para antes de enviar. Você confere e clica Enviar; a proposta mostra "Preenchida · falta Enviar".',
    ],
  },
  {
    id: '2026-12-10-fila-propostas-por-vaga',
    data: '2026-12-10',
    titulo: 'Fila de propostas e app sem travar',
    itens: [
      'Selecionar → "Fazer propostas": sai na hora, sem ficar carregando, e mostra um pedido para cada vaga. Toque em "Abrir no Claude" em cada uma: um chat por vaga, todas ao mesmo tempo.',
      'O que você não abrir, o Claude faz primeiro na rodada de hora em hora.',
      'A aba Propostas mostra quantas vagas estão esperando na fila.',
      'O app não fica mais preso carregando quando o banco engasga: ele desiste rápido e tenta de novo.',
    ],
  },
  {
    id: '2026-12-10-taxa-workana',
    data: '2026-12-10',
    titulo: 'Preço já desconta os 20% da Workana',
    itens: [
      'O preço sugerido fecha num número redondo e vendável (450, 750, 1.200…), sem passar do mínimo do cliente.',
      'Aparece quanto você recebe de verdade (80%) e as horas que cabem são contadas em cima disso.',
      'O Claude segue a mesma regra ao montar as propostas.',
    ],
  },
  {
    id: '2026-12-09-imagens-rapidas-regras',
    data: '2026-12-09',
    titulo: 'Imagens na hora e propostas com suas regras',
    itens: [
      'As imagens dos mockups ficam prontas antes de você abrir a proposta e depois abrem na hora, no celular e no PC.',
      'O arquivo baixado já vem com nome: título da vaga, número e nome da tela.',
      'As propostas seguem as suas regras novas: até 12 linhas, foco no resultado, prazo mínimo de 5 dias.',
      'Extensão 1.3.3: os 2 PCs se revezam (cada um a cada 3 a 6 min, no máximo 1 olhada a cada 3 min no total) e, se a Workana reclamar do IP, ela espera sozinha e volta.',
    ],
  },
  {
    id: '2026-12-09-linkedin-local',
    data: '2026-12-09',
    titulo: 'Empregos: busca no lugar certo',
    itens: [
      'O LinkedIn ignorava "Brasil" e mandava vagas dos EUA. Agora as buscas usam o código do país: Brasil, América Latina e Worldwide.',
      'As buscas em inglês agora olham a América Latina, onde estão as vagas de fora que aceitam quem mora no Brasil.',
      'O Claude espera o texto completo da vaga antes de dar nota (até 12 h).',
    ],
  },
  {
    id: '2026-12-09-abertura-spinner',
    data: '2026-12-09',
    titulo: 'Abertura com logo e carregamento novo',
    itens: ['Ao abrir o app do zero, o logo aparece por 1 segundo. Quando algo está carregando, aparece um círculo girando.'],
  },
  {
    id: '2026-12-09-vigia-mais-rapida',
    data: '2026-12-09',
    titulo: 'Vagas chegam mais rápido',
    itens: [
      'A vigia agora olha português, inglês e espanhol de uma vez a cada olhada. Antes ela alternava, e cada idioma só era visto a cada 10 a 18 minutos.',
      'Com a extensão 1.3.1 a olhada acontece a cada 1 a 2 minutos.',
    ],
  },
  {
    id: '2026-12-09-lixeira-aprovadas',
    data: '2026-12-09',
    titulo: 'Lixeira e Aprovadas',
    itens: [
      'Descartadas virou Lixeira, separada no botão de etapas, com filtro Hoje, Ontem, 3 dias e Tudo.',
      'Nova etapa Aprovadas: em Enviadas, arraste para a direita (ou toque em "Ganhei") e diga quanto ganhou.',
      'As Métricas mostram quanto você ganhou no total e nos últimos 30 dias, e quantas propostas viraram trabalho.',
    ],
  },
  {
    id: '2026-12-09-miniaturas-mockups',
    data: '2026-12-09',
    titulo: 'Mockups em miniatura',
    itens: ['As imagens da proposta aparecem pequenas, lado a lado. Toque numa para abrir em tela cheia e salvar.'],
  },
  {
    id: '2026-12-09-proposta-pt-valores',
    data: '2026-12-09',
    titulo: 'Propostas: português primeiro, valores no topo e baixar todas as imagens',
    itens: [
      'Proposta em inglês ou espanhol aparece primeiro em português para você ler; "Para enviar" mostra a que vai para o cliente, e o Copiar copia essa.',
      'Valor total, valor da hora, horas e prazo ficam logo no começo da proposta.',
      'Botão "Baixar todas as imagens" salva todos os mockups de uma vez.',
    ],
  },
  {
    id: '2026-12-09-botao-etapas',
    data: '2026-12-09',
    titulo: 'Etapas num botão na altura do dedão',
    itens: ['As abas pequenas do topo viraram um botão flutuante embaixo, à direita. Toque nele para escolher Novas, Interessa, Propostas, Enviadas ou Descartadas.'],
  },
  {
    id: '2026-12-09-etapa-propostas',
    data: '2026-12-09',
    titulo: 'Propostas virou uma etapa da Workana',
    itens: [
      'Agora o caminho é Novas → Interessa → Propostas → Enviadas. Quando o Claude termina a proposta, a vaga sai de Interessa e vai para Propostas.',
      'Em Propostas: arraste para a direita quando enviar, para a esquerda para descartar. O botão Propostas saiu da barra de baixo.',
    ],
  },
  {
    id: '2026-12-09-arrastar-propostas',
    data: '2026-12-09',
    titulo: 'Arrastar nas Propostas',
    itens: ['Na aba Propostas, arraste a proposta para a direita quando enviar e para a esquerda para descartar.'],
  },
  {
    id: '2026-12-09-grupos-propostas',
    data: '2026-12-09',
    titulo: 'Propostas na hora, em grupo',
    itens: [
      'Em Selecionar, marque as vagas e toque em "Fazer propostas agora": vira um grupo (ex.: Grupo 3) e o Claude abre com o pedido pronto, sem esperar a rodada.',
      'Na aba Propostas: horário da próxima rodada, andamento dos grupos e "Cancelar proposta" (vai para Descartadas).',
    ],
  },
  {
    id: '2026-12-09-proposta-pronta',
    data: '2026-12-09',
    titulo: 'Proposta e mockup prontos nas vagas em Interessa',
    itens: [
      'De hora em hora o Claude escreve a proposta no seu novo modelo e desenha 1 a 3 telas de mockup para cada vaga em Interessa.',
      'Aba nova "Propostas" na barra de baixo: todas as prontas com "Copiar proposta", "Salvar imagem" em cada tela e "Enviei". Valor, horas e prazo têm botão de copiar cada um, para colar nos campos da Workana.',
      'Não gostou? "Pedir outra versão" com o que mudar, e ele refaz na rodada seguinte.',
    ],
  },
  {
    id: '2026-12-09-traduzir-navegador',
    data: '2026-12-09',
    titulo: 'Traduzir voltou a funcionar',
    itens: [
      'Os tradutores grátis bloqueavam o servidor por excesso de uso. Agora, se o servidor não conseguir, o próprio celular traduz e o app guarda.',
      'Vale para vagas da Workana e de Empregos.',
    ],
  },
  {
    id: '2026-12-09-empregos',
    data: '2026-12-09',
    titulo: 'Empregos remotos do LinkedIn',
    itens: [
      'Aba Empregos na barra de baixo: vagas remotas do Brasil e do mundo, com nota do Claude e as melhores no topo. Claude e Métricas têm a chave Workana / Empregos.',
      'Arrastou para a direita: o Claude adapta e-mail e currículo à vaga e o Gmail envia sozinho quando a vaga tem e-mail.',
      'Respostas das empresas aparecem na vaga e chegam como aviso no celular.',
      'Ícone novo (globo). Precisa da extensão 1.2.1 e de configurar o Gmail em Empregos → Ajustes.',
    ],
  },
  {
    id: '2026-12-09-proposta',
    data: '2026-12-09',
    titulo: 'Preço em reais e proposta nova',
    itens: [
      'Orçamento da vaga em reais e quadro "Seu preço": mínimo do cliente e quantas horas cabem (sua hora em Ajustes, R$ 50).',
      'Proposta no formato novo: prova logo no começo, entrega sem risco e próximo passo. Sem valor, prazo nem validade no texto.',
      'Botão Traduzir na vaga e botão "Buscar texto completo" (precisa da extensão 1.1.0).',
      'Aviso de novidades: quando o app for atualizado, chega uma notificação como esta.',
    ],
  },
]

/** Chamado quando o servidor sobe: se a novidade do topo ainda não foi avisada, manda o push. */
export async function avisarNovidade(enviar?: Enviar): Promise<boolean> {
  const nova = NOVIDADES[0]
  if (!nova) return false
  const sql = db()
  // grava antes de enviar: se dois servidores subirem juntos, só um avisa
  const r = await sql`insert into configuracao (chave, valor) values ('novidade_avisada', ${sql.json({ id: nova.id })})
    on conflict (chave) do update set valor = excluded.valor
    where configuracao.valor->>'id' is distinct from ${nova.id}
    returning chave`
  if (r.length === 0) return false
  await avisarTodos({ titulo: `App atualizado: ${nova.titulo}`, corpo: nova.itens.join(' • ').slice(0, 300), url: '/?novidades=1', tag: 'novidade' }, enviar)
  return true
}

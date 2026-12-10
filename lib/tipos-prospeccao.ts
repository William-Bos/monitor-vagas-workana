// Clientes locais (prospecção): tipos e textos usados no app e no conector. Sem banco aqui, o app também importa.

export const STATUS_EMPRESA = ['nova', 'enviada', 'respondeu', 'reuniao', 'fechou', 'descartada'] as const
export type StatusEmpresa = (typeof STATUS_EMPRESA)[number]

export const NOME_STATUS_EMPRESA: Record<StatusEmpresa, string> = {
  nova: 'A enviar',
  enviada: 'Enviada',
  respondeu: 'Respondeu',
  reuniao: 'Conversa marcada',
  fechou: 'Fechou',
  descartada: 'Descartada',
}

export interface EmpresaProspeccao {
  id: number
  buscaId: number
  nome: string
  ramo: string | null
  bairro: string | null
  endereco: string | null
  telefone: string
  telefoneDigitos: string
  celular: boolean
  nota: number | null
  avaliacoes: number | null
  site: string | null
  linkMaps: string | null
  prioridade: number
  diagnostico: string
  solucao: string
  mensagem: string
  proposta: string
  status: StatusEmpresa
  criadaEm: string
  mudouEm: string
}

export interface BuscaProspeccao {
  id: number
  cidade: string
  ramo: string
  quantidade: number
  observacao: string | null
  resumo: string | null
  criadaEm: string
  concluidaEm: string | null
  empresas: EmpresaProspeccao[]
}

/** Ramos sugeridos na tela: os que mais combinam com o portfólio do William. */
export const RAMOS_SUGERIDOS = [
  'clínica odontológica',
  'clínica de estética',
  'barbearia',
  'salão de beleza',
  'pet shop',
  'clínica veterinária',
  'oficina mecânica',
  'academia',
  'fisioterapia',
  'escritório de contabilidade',
]

export const CIDADES_SUGERIDAS = ['Canoas', 'Cachoeirinha', 'Gravataí', 'Porto Alegre', 'Esteio', 'Sapucaia do Sul']

/** Só os dígitos, com DDD e sem o 55 do Brasil nem o 0 da operadora. */
export function digitosTelefone(telefone: string): string {
  let d = telefone.replace(/\D/g, '')
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2)
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return d
}

/** Celular brasileiro: DDD + 9 dígitos começando com 9. É o que costuma ter WhatsApp. */
export const ehCelular = (digitos: string) => digitos.length === 11 && digitos[2] === '9'

/** Link que abre a conversa no WhatsApp com a mensagem já escrita (o William só confere e envia). */
export const linkWhatsApp = (digitos: string, mensagem: string) =>
  `https://wa.me/55${digitos}?text=${encodeURIComponent(mensagem)}`

/** Pedido que vai para o Claude (no Chrome, onde ele consegue abrir o Google Maps). */
export function pedidoProspeccao(b: Pick<BuscaProspeccao, 'id' | 'cidade' | 'ramo' | 'quantidade' | 'observacao'>): string {
  return [
    `Procure clientes para mim: ${b.ramo} em ${b.cidade}, ${b.quantidade} empresas (busca ${b.id}). ` +
      'Use o conector "Vagas Workana" e o Chrome (Claude in Chrome) para abrir o Google Maps.',
    b.observacao ? `Observação minha: ${b.observacao}` : '',
    `1. Chame ler_prospeccao com busca_id ${b.id}. As regras que ela devolver (como_prospectar) valem mais que este texto.`,
    '2. Procure no Google Maps, abra a ficha de cada candidata e escolha as melhores oportunidades, só as que têm telefone.',
    '3. Grave cada uma com registrar_empresa_prospeccao (diagnóstico, solução, mensagem curta e proposta).',
    `4. No fim, chame concluir_busca_prospeccao com busca_id ${b.id} e um resumo curto, e me diga as 3 melhores.`,
    'Não mande mensagem para ninguém: eu envio pelo app.',
  ]
    .filter(Boolean)
    .join('\n')
}

/** Regras de prospecção que o Claude lê em ler_prospeccao. */
export const COMO_PROSPECTAR = [
  'BUSCA (Google Maps pelo Chrome):',
  '• Abra https://www.google.com/maps/search/<ramo>+em+<cidade>?hl=pt-BR e role a lista até ter 3 a 4 vezes a quantidade pedida. Repita com 2 ou 3 bairros da cidade para achar negócios menores.',
  '• A lista já mostra nome, nota, número de avaliações e telefone. Descarte quem não tem telefone e quem está em telefones_ja_gravados.',
  '• Prefira celular: DDD + 9 dígitos começando com 9 costuma ser WhatsApp. Fixo também vale, mas fica com prioridade menor (o William precisa ligar).',
  '• Pule redes e franquias, quem tem milhares de avaliações e quem já tem tudo na ficha (site próprio, WhatsApp e agendamento online).',
  'FICHA (abra cada candidata):',
  '• "Adicionar website" = sem site. Site que é Instagram, Facebook ou link de bio = sem site próprio. "Reivindicar esta empresa" = ficha do Google sem dono (ninguém responde as avaliações).',
  '• Veja se há botão de WhatsApp ou de agendamento, a nota e quantas avaliações tem.',
  '• Leia as avaliações (ordene pelas mais baixas se der) e procure padrões: demora para responder, recepção, dificuldade de marcar, atendimento fora do horário, pedido errado, poucas avaliações.',
  '• Se não houver nenhum sinal (tudo ótimo, tudo pronto), pule e pegue outra.',
  'ESCOLHA E PRIORIDADE (1 = melhor, 5 = fraca): sinal claro de problema + celular + sem site próprio vem primeiro.',
  'SOLUÇÃO: varie entre as empresas, conforme o diagnóstico, e sempre ligada ao portfólio: atendimento no WhatsApp com IA (responde, marca, passa para a equipe), ' +
    'agenda com confirmação e lembrete automático, página simples com botão de WhatsApp, cuidar da ficha do Google e pedir avaliações, robô para tarefa repetitiva.',
  'MENSAGEM (primeiro contato no WhatsApp): até 50 palavras. "Oi, tudo bem? Sou o William, desenvolvedor aqui de <cidade>." + UM fato real que você viu na ficha + o que dá para fazer + oferecer mostrar em 10 minutos, terminando com pergunta. ' +
    'Sem preço, sem link, sem "Prezados".',
  'PROPOSTA (vai só se a pessoa responder): 90 a 140 palavras, tom de conversa. O problema que você percebeu (parafraseado: NUNCA copie trecho de avaliação), a solução em 1 ou 2 frases, o resultado para o negócio e um convite para conversa de 15 minutos. ' +
    'Pode dizer que já tem um sistema parecido pronto para mostrar (portfólio). Varie a redação entre as empresas.',
  'HONESTIDADE: só afirme o que viu na ficha. Nunca invente números, clientes, resultados ou reclamações. Não diga "vocês não têm site" se a ficha só não mostra: diga "no Google não aparece um site".',
  'NUNCA envie mensagem, ligue ou preencha formulário de ninguém: só grave. Quem envia é o William.',
].join('\n')

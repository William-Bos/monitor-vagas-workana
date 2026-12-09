import type { VagaExtraida } from './tipos.js'

/** Texto pronto para colar numa conversa com o Claude. */
export function montarPrompt(vaga: VagaExtraida, perfil: string): string {
  const linhas = [
    'Encontrei esta vaga na Workana e quero mandar uma proposta.',
    '',
    perfil ? `Sobre mim: ${perfil}` : null,
    perfil ? '' : null,
    `Título: ${vaga.titulo}`,
    `Orçamento: ${vaga.orcamentoTexto ?? 'não informado'}${vaga.porHora ? ' (por hora)' : ''}`,
    vaga.propostas != null ? `Propostas até agora: ${vaga.propostas}` : null,
    vaga.pais ? `Cliente: ${vaga.pais}` : null,
    vaga.habilidades.length ? `Habilidades pedidas: ${vaga.habilidades.join(', ')}` : null,
    `Link: ${vaga.url}`,
    '',
    'Descrição do cliente:',
    '"""',
    vaga.descricao.trim(),
    '"""',
    '',
    'Me ajude assim:',
    '1. Resuma em 3 linhas o que o cliente realmente precisa e o que ficou em aberto.',
    '2. Monte um mockup visual da tela principal da solução, que eu possa mostrar como imagem na proposta.',
    '3. Escreva a proposta para eu colar na Workana: curta, em português, começando pelo problema do cliente, ' +
      'dizendo como eu faria, com prazo e valor sugeridos e 2 perguntas para tirar dúvidas. ' +
      'Sem links externos nem contato fora da Workana, porque as regras proíbem.',
  ]
  return linhas.filter((l) => l !== null).join('\n')
}

/** Link que abre o Claude já com o prompt (cortado se ficar grande demais para um link). */
export function linkClaude(prompt: string, limite = 6000): string {
  const texto = prompt.length > limite ? prompt.slice(0, limite) + '\n[descrição cortada, veja o link da vaga]' : prompt
  return `https://claude.ai/new?q=${encodeURIComponent(texto)}`
}

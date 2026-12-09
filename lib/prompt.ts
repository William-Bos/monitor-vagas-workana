import type { VagaExtraida } from './tipos.js'

function blocoVaga(vaga: VagaExtraida): (string | null)[] {
  return [
    `Título: ${vaga.titulo}`,
    `Orçamento: ${vaga.orcamentoTexto ?? 'não informado'}${vaga.porHora ? ' (por hora)' : ''}`,
    vaga.propostas != null ? `Propostas até agora: ${vaga.propostas}` : null,
    vaga.pais ? `Cliente: ${vaga.pais}` : null,
    vaga.habilidades.length ? `Habilidades pedidas: ${vaga.habilidades.join(', ')}` : null,
    `Link: ${vaga.url}`,
    'Descrição do cliente:',
    '"""',
    vaga.descricao.trim() || '(sem descrição na lista; veja o link)',
    '"""',
  ]
}

/** Prompt com várias vagas de uma vez: o Claude compara, escolhe e monta as propostas. */
export function montarPromptVarias(vagas: VagaExtraida[], perfil: string): string {
  if (vagas.length === 1) return montarPrompt(vagas[0], perfil)
  const linhas: (string | null)[] = [
    `Separei ${vagas.length} vagas da Workana e quero mandar propostas. Use a skill proposta-workana se ela estiver disponível.`,
    '',
    perfil ? `Sobre mim: ${perfil}` : null,
    perfil ? '' : null,
  ]
  vagas.forEach((v, i) => linhas.push(`=== Vaga ${i + 1} ===`, ...blocoVaga(v), ''))
  linhas.push(
    'Me ajude assim:',
    '1. Compare as vagas numa tabela: o que o cliente precisa, o quanto combina comigo, concorrência, valor e riscos. Diga em qual eu deveria focar primeiro.',
    '2. Para cada vaga, monte um mockup visual da tela principal da solução, que eu possa mostrar como imagem na proposta.',
    '3. Para cada vaga, escreva a proposta para eu colar na Workana: curta, em português, começando pelo problema do cliente, ' +
      'dizendo como eu faria, com prazo e valor sugeridos e 2 perguntas para tirar dúvidas. ' +
      'Sem links externos nem contato fora da Workana, porque as regras proíbem.',
  )
  return linhas.filter((l) => l !== null).join('\n')
}

/** Texto pronto para colar numa conversa com o Claude. */
export function montarPrompt(vaga: VagaExtraida, perfil: string): string {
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

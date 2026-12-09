import type { Filtros, VagaExtraida } from './tipos.js'
import { sugerirPreco } from './filtros.js'

type Preco = Pick<Filtros, 'valorHora' | 'cotacaoDolar'>

const reais = (n: number) => `R$ ${n.toLocaleString('pt-BR')}`

/** Linha com o preço que o William vai cobrar (mínimo do cliente) e quantas horas isso paga. */
function linhaPreco(vaga: VagaExtraida, preco?: Preco): string | null {
  if (!preco) return null
  const p = sugerirPreco(vaga, preco)
  if (!p) return `Meu preço: minha hora vale ${reais(preco.valorHora)}; o cliente não informou orçamento, então sugira um valor.`
  if (p.porHora) return `Meu preço: vou cobrar ${reais(p.preco)} por hora (o mínimo que o cliente ofereceu).`
  return `Meu preço: vou cobrar ${reais(p.preco)} (o mínimo do cliente, em reais). Minha hora vale ${reais(preco.valorHora)}, então cabem ${p.horas} horas: ajuste o escopo para caber nisso e deixe o resto como fase 2.`
}

/** Formato da proposta: o mesmo no prompt copiado e nos rascunhos que o Claude grava pelo conector. */
export const FORMATO_PROPOSTA =
  'Formato da proposta (curta, em português, uns 8 a 12 linhas): ' +
  '(1) as 2 primeiras linhas são as que o cliente vê antes de abrir: comece pelo problema dele e uma prova concreta de algo parecido que eu já fiz (use meu perfil; nada inventado); ' +
  '(2) como eu resolveria, em 2 ou 3 passos simples, sem jargão; ' +
  '(3) como eu entrego para tirar o risco dele: uma primeira versão para ele testar cedo e ajustes inclusos; ' +
  '(4) 1 ou 2 perguntas específicas sobre o projeto; ' +
  '(5) feche com um próximo passo fácil de responder, por exemplo "posso começar pela parte X, faz sentido?". ' +
  'Sem links externos nem contato fora da Workana, porque as regras proíbem.'

const SEM_VALOR_NA_PROPOSTA =
  'Não coloque valor, prazo nem validade no texto da proposta (eu preencho isso nos campos da Workana). ' +
  'Depois da proposta, me diga separado: valor, prazo em dias e quantas horas o escopo leva.'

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
    '2. Para cada vaga, monte um mockup visual da tela principal da solução, que eu possa mostrar como imagem na proposta.',
    '3. Para cada vaga, escreva a proposta para eu colar na Workana. ' + FORMATO_PROPOSTA + ' ' + SEM_VALOR_NA_PROPOSTA,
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
    '2. Monte um mockup visual da tela principal da solução, que eu possa mostrar como imagem na proposta.',
    '3. Escreva a proposta para eu colar na Workana. ' + FORMATO_PROPOSTA + ' ' + SEM_VALOR_NA_PROPOSTA,
  ]
  return linhas.filter((l) => l !== null).join('\n')
}

/** Link que abre o Claude já com o prompt (cortado se ficar grande demais para um link). */
export function linkClaude(prompt: string, limite = 6000): string {
  const texto = prompt.length > limite ? prompt.slice(0, limite) + '\n[descrição cortada, veja o link da vaga]' : prompt
  return `https://claude.ai/new?q=${encodeURIComponent(texto)}`
}

// Ferramentas do Claude para os clientes locais: ler a busca pedida, gravar cada empresa e concluir.
import { PORTFOLIO } from '../lib/prompt.js'
import { buscasPendentes, concluirBusca, obterBusca, salvarEmpresa, telefonesGravados, validarEmpresa } from '../lib/prospeccao.js'
import { COMO_PROSPECTAR } from '../lib/tipos-prospeccao.js'
import { avisarTodos } from '../lib/push.js'
import type { FerramentaEmprego as Ferramenta } from './ferramentas-emprego.js'

const resumoBusca = (b: { id: number; cidade: string; ramo: string; quantidade: number; observacao: string | null }, gravadas?: number) => ({
  busca_id: b.id,
  cidade: b.cidade,
  ramo: b.ramo,
  quantidade: b.quantidade,
  observacao: b.observacao,
  ...(gravadas == null ? {} : { ja_gravadas: gravadas }),
})

export const FERRAMENTAS_PROSPECCAO: Record<string, Ferramenta> = {
  ler_prospeccao: {
    descricao:
      'Clientes locais: lê a busca que o William pediu no app (cidade, ramo, quantidade), as regras de como procurar no Google Maps e escrever a abordagem, ' +
      'o portfólio dele e os telefones já gravados (para não repetir). Sem busca_id, lista as buscas pendentes. Chame primeiro.',
    esquema: { type: 'object', properties: { busca_id: { type: 'integer' } } },
    somenteLeitura: true,
    rodar: async (a) => {
      const id = Number(a.busca_id)
      const telefones = await telefonesGravados()
      const base = { como_prospectar: COMO_PROSPECTAR, portfolio: PORTFOLIO, telefones_ja_gravados: telefones }
      if (Number.isInteger(id) && id > 0) {
        const b = await obterBusca(id)
        if (!b) throw new Error('Busca não encontrada')
        return { busca: { ...resumoBusca(b, b.empresas.length), concluida: b.concluidaEm != null }, ...base }
      }
      return { buscas_pendentes: (await buscasPendentes()).map((b) => resumoBusca(b)), ...base }
    },
  },
  registrar_empresa_prospeccao: {
    descricao:
      'Grava UMA empresa achada no Google Maps para a busca, com diagnóstico, solução, mensagem de primeiro contato e proposta. Só empresas com telefone. ' +
      'Telefone que já está gravado volta como repetida (pegue outra).',
    esquema: {
      type: 'object',
      properties: {
        busca_id: { type: 'integer' },
        nome: { type: 'string' },
        ramo: { type: 'string', description: 'Categoria que o Google mostra, ex.: "Clínica odontológica"' },
        bairro: { type: 'string' },
        endereco: { type: 'string' },
        telefone: { type: 'string', description: 'Como aparece na ficha, ex.: "(51) 99802-3649"' },
        nota: { type: 'number', description: 'Nota no Google, ex.: 4.8' },
        avaliacoes: { type: 'integer', description: 'Número de avaliações' },
        site: { type: 'string', description: 'Site da ficha (só o domínio basta); vazio se não tem. Instagram/Facebook: escreva "instagram" ou "facebook".' },
        link_maps: { type: 'string', description: 'Link da ficha no Google Maps (https://www.google.com/maps/...)' },
        prioridade: { type: 'integer', minimum: 1, maximum: 5, description: '1 = melhor oportunidade, 5 = fraca' },
        diagnostico: { type: 'string', description: '1 a 3 frases curtas para o William: o que a ficha e as avaliações mostram (sem citar avaliação literal)' },
        solucao: { type: 'string', description: 'O que oferecer, em uma frase' },
        mensagem: { type: 'string', description: 'Primeiro contato no WhatsApp, até 50 palavras (regras em como_prospectar)' },
        proposta: { type: 'string', description: 'Proposta para quando responder, 90 a 140 palavras (regras em como_prospectar)' },
      },
      required: ['busca_id', 'nome', 'telefone', 'prioridade', 'diagnostico', 'solucao', 'mensagem', 'proposta'],
    },
    rodar: async (a) => {
      const e = validarEmpresa(a)
      if (typeof e === 'string') throw new Error(e)
      const r = await salvarEmpresa(e)
      if (r === 'sem_busca') throw new Error('Busca não encontrada')
      if (r === 'repetida') return { ok: false, repetida: true, aviso: 'Esse telefone já está gravado. Pegue outra empresa.' }
      return { ok: true, empresa_id: r.id }
    },
  },
  concluir_busca_prospeccao: {
    descricao: 'Fecha a busca de clientes locais com um resumo curto (aparece no app) e avisa no celular do William.',
    esquema: {
      type: 'object',
      properties: {
        busca_id: { type: 'integer' },
        resumo: { type: 'string', description: 'Ex.: "10 dentistas com telefone; melhores: Gold (ficha sem dono), Pronto Socorro 24h, Dr. Haroldo (sem site)."' },
      },
      required: ['busca_id', 'resumo'],
    },
    rodar: async (a) => {
      const id = Number(a.busca_id)
      const resumo = typeof a.resumo === 'string' ? a.resumo.trim().slice(0, 1000) : ''
      if (!resumo) throw new Error('resumo é obrigatório')
      if (!Number.isInteger(id) || !(await concluirBusca(id, resumo))) throw new Error('Busca não encontrada')
      const b = await obterBusca(id)
      const avisos = await avisarTodos({
        titulo: `${b?.empresas.length ?? 0} clientes prontos: ${b?.ramo ?? ''} em ${b?.cidade ?? ''}`.trim(),
        corpo: resumo.slice(0, 140),
        url: '/clientes',
        tag: `prospeccao-${id}`,
      })
      return { ok: true, empresas: b?.empresas.length ?? 0, avisos_enviados: avisos }
    },
  },
}

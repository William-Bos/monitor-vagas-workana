// Ferramentas do Claude para as vagas de EMPREGO (LinkedIn): nota, e-mail e currículo adaptados, respostas.
import { avisarTodos } from '../lib/push.js'
import { contarEmpregosSemAnalise, listarEmpregosSemAnalise, obterEmprego, obterFiltrosEmprego } from '../lib/empregos.js'
import {
  classificarResposta, listarPreparando, listarRespostasSemClassificar, salvarAnaliseEmprego, validarAnaliseEmprego,
} from '../lib/candidaturas.js'
import { NOME_CONTRATO, type Emprego, type FiltrosEmprego, type TipoResposta } from '../lib/tipos-emprego.js'
import { haQuantoTempo } from '../lib/texto.js'
import { listarRelatorios, salvarRelatorio, ultimoRelatorio } from '../lib/analise.js'

type Args = Record<string, unknown>
export interface FerramentaEmprego {
  descricao: string
  esquema: Record<string, unknown>
  somenteLeitura?: boolean
  rodar: (a: Args) => Promise<unknown>
}

const inteiro = (x: unknown, padrao: number, max: number) => (Number.isInteger(x) && (x as number) > 0 ? Math.min(x as number, max) : padrao)
const TIPOS: TipoResposta[] = ['entrevista', 'teste', 'pedido_info', 'recusa', 'visualizada', 'recebida', 'outro']

export const COMO_ESCREVER = [
  'Idioma: o MESMO da vaga (vaga em inglês → e-mail e currículo em inglês; em espanhol → espanhol).',
  'Currículo (curriculo_md): parta do curriculo_base e use SÓ fatos que estão nele. Nunca invente empresa, cargo, tempo, diploma, certificação, nível de idioma ou tecnologia. ' +
    'Pode reordenar, cortar e reescrever para destacar o que a vaga pede, e trazer para cima os projetos que provam os requisitos. Uma página. ' +
    'Markdown: "# Nome", uma linha de contato, depois "## Resumo" (2-3 linhas mirando a vaga), "## Experiência", "## Projetos", "## Formação", "## Habilidades", "## Idiomas".',
  'E-mail (email_assunto + email_corpo, texto puro): até 120 palavras. Assunto com o cargo e o nome. Diga a vaga e que viu no LinkedIn; ' +
    '2 provas concretas ligadas aos requisitos principais; disponibilidade para remoto (e PJ/contractor se for o caso); currículo em anexo; ' +
    'termine com um próximo passo simples e assine com o nome. Sem exagero, sem "venho por meio desta", sem inventar.',
  'Se a vaga não tem e-mail, escreva do mesmo jeito: o William cola o texto como carta no site e usa o currículo em PDF.',
].join('\n')

function compacta(e: Emprego, inteira = true) {
  return {
    id: e.id,
    titulo: e.titulo,
    empresa: e.empresa,
    local: e.local,
    modalidade: e.modalidade,
    contrato_detectado: e.contrato ? NOME_CONTRATO[e.contrato] : null,
    nivel: e.nivel,
    salario: e.salarioTexto,
    publicada: `${haQuantoTempo(e.publicadaEm)} (${e.publicadaEm})`,
    descricao: inteira ? e.descricao || '(ainda sem descrição: a extensão busca a página da vaga)' : e.descricao.slice(0, 280),
    descricao_completa: e.descricaoCompleta,
    email_de_contato: e.emailContato,
    candidatura_no_site: e.candidaturaUrl,
    candidatura_simplificada_linkedin: e.simplificada,
    status: e.status,
    passa_no_filtro: e.combina,
    link: e.url,
    analise: e.analise && { nota: e.analise.nota, resumo: e.analise.resumo, tem_materiais: Boolean(e.analise.curriculoMd && e.analise.emailCorpo) },
    candidatura: e.candidatura && { situacao: e.candidatura.situacao, para: e.candidatura.para },
  }
}

async function preparando(filtros: FiltrosEmprego) {
  const ids = await listarPreparando()
  const lista = await Promise.all(ids.slice(0, 20).map((id) => obterEmprego(id, filtros)))
  return lista.filter((e): e is Emprego => e != null)
}

export const FERRAMENTAS_EMPREGO: Record<string, FerramentaEmprego> = {
  ler_criterios_emprego: {
    descricao:
      'Vagas de EMPREGO remoto (LinkedIn): currículo base do William, critérios de nota, como escrever e-mail e currículo adaptados e o que está pendente. Chame primeiro.',
    esquema: { type: 'object', properties: {} },
    somenteLeitura: true,
    rodar: async () => {
      const f = await obterFiltrosEmprego()
      return {
        curriculo_base: f.curriculo || '(vazio: peça ao William para colar o currículo em Ajustes → Empregos; sem ele não escreva currículo nem e-mail)',
        nome: f.nome,
        criterios_de_nota: f.criterios,
        contratos_preferidos: f.contratos.map((c) => NOME_CONTRATO[c]),
        salario_minimo_mensal_reais: f.salarioMinimo || null,
        como_escrever: COMO_ESCREVER,
        ultimo_relatorio_emprego: (await ultimoRelatorio('empregos'))?.fim ?? null,
        pendentes: {
          vagas_sem_analise: await contarEmpregosSemAnalise(f),
          candidaturas_a_preparar: (await listarPreparando()).length,
          respostas_sem_classificar: (await listarRespostasSemClassificar(100)).length,
        },
        como_registrar:
          '1) listar_candidaturas_a_preparar: são vagas que o William JÁ escolheu; para cada uma, registrar_analise_emprego com nota, resumo, email_assunto, email_corpo e curriculo_md (se tiver e-mail o envio é automático, então capriche). ' +
          '2) listar_empregos_sem_analise: registrar_analise_emprego com nota 0-10 (remoto, stack, nível, contrato, salário), resumo de 1 frase, pontos_bons, pontos_ruins, etiquetas; ' +
          'para nota 7 ou mais escreva também email_assunto, email_corpo e curriculo_md, para o envio sair na hora quando ele arrastar. Se a descrição citar um e-mail para mandar currículo, preencha email_contato. ' +
          '3) listar_respostas_sem_classificar: classificar_resposta em cada uma. ' +
          '4) registrar_relatorio_emprego com o resumo do período (vagas novas, as melhores, candidaturas enviadas e respostas).',
      }
    },
  },
  listar_candidaturas_a_preparar: {
    descricao: 'Vagas de emprego que o William arrastou para "Quero" e ainda esperam e-mail e currículo adaptados. Faça estas primeiro.',
    esquema: { type: 'object', properties: {} },
    somenteLeitura: true,
    rodar: async () => (await preparando(await obterFiltrosEmprego())).map((e) => compacta(e)),
  },
  listar_empregos_sem_analise: {
    descricao: 'Vagas de emprego remoto dos últimos 3 dias, que passam nos filtros e ainda não têm nota.',
    esquema: { type: 'object', properties: { limite: { type: 'integer', minimum: 1, maximum: 40, description: 'Padrão 20' } } },
    somenteLeitura: true,
    rodar: async (a) => (await listarEmpregosSemAnalise(await obterFiltrosEmprego(), inteiro(a.limite, 20, 40))).map((e) => compacta(e)),
  },
  ver_emprego: {
    descricao: 'Mostra uma vaga de emprego inteira pelo id.',
    esquema: { type: 'object', properties: { emprego_id: { type: 'integer' } }, required: ['emprego_id'] },
    somenteLeitura: true,
    rodar: async (a) => {
      const e = Number.isInteger(a.emprego_id) ? await obterEmprego(a.emprego_id as number, await obterFiltrosEmprego()) : null
      if (!e) throw new Error('Vaga não encontrada')
      return { ...compacta(e), analise: e.analise, candidatura: e.candidatura, respostas: e.respostas }
    },
  },
  registrar_analise_emprego: {
    descricao:
      'Grava a nota e, quando houver, o e-mail e o currículo adaptados de uma vaga de emprego. Se a vaga já está em "Quero" e tem e-mail de contato, o currículo sai sozinho pelo Gmail dele.',
    esquema: {
      type: 'object',
      properties: {
        emprego_id: { type: 'integer' },
        nota: { type: 'integer', minimum: 0, maximum: 10 },
        resumo: { type: 'string', description: 'Uma frase: por que essa nota' },
        pontos_bons: { type: 'array', items: { type: 'string' } },
        pontos_ruins: { type: 'array', items: { type: 'string' }, description: 'Inclua requisitos que ele não tem' },
        etiquetas: { type: 'array', items: { type: 'string' }, description: 'Ex.: pj, internacional, python, ingles, junior-ok' },
        contrato: { type: 'string', enum: ['pj', 'clt', 'freela', 'estagio', 'pj_ou_clt'] },
        email_contato: { type: 'string', description: 'E-mail para mandar currículo, se a descrição disser' },
        email_assunto: { type: 'string' },
        email_corpo: { type: 'string', description: 'Texto puro, no idioma da vaga, seguindo como_escrever' },
        curriculo_md: { type: 'string', description: 'Currículo adaptado em Markdown, no idioma da vaga, só com fatos do curriculo_base' },
      },
      required: ['emprego_id', 'nota', 'resumo'],
    },
    rodar: async (a) => {
      const r = validarAnaliseEmprego({
        empregoId: a.emprego_id as number,
        nota: a.nota as number,
        resumo: a.resumo as string,
        pontosBons: a.pontos_bons as string[],
        pontosRuins: a.pontos_ruins as string[],
        etiquetas: a.etiquetas as string[],
        contrato: a.contrato as string,
        emailContato: a.email_contato as string,
        emailAssunto: a.email_assunto as string,
        emailCorpo: a.email_corpo as string,
        curriculoMd: a.curriculo_md as string,
      })
      if (typeof r === 'string') throw new Error(r)
      const salvo = await salvarAnaliseEmprego(r)
      if (!salvo) throw new Error('Vaga não encontrada')
      const e = await obterEmprego(r.empregoId, await obterFiltrosEmprego())
      if (salvo.primeira && r.nota >= 8 && e?.status === 'nova') {
        await avisarTodos({
          titulo: `Vaga remota nota ${r.nota}${e.empresa ? ` · ${e.empresa}` : ''}`,
          corpo: `${e.titulo}: ${r.resumo}`.slice(0, 180),
          url: `/empregos?vaga=${e.id}`,
          tag: `emprego-${e.id}`,
        })
      }
      return { ok: true, emprego_id: r.empregoId, candidatura: e?.candidatura?.situacao ?? null }
    },
  },
  registrar_relatorio_emprego: {
    descricao:
      'Grava o resumo do período das vagas de EMPREGO (tela Claude do app Empregos). Destaques = ids das melhores vagas novas; se houver, avisa no celular.',
    esquema: {
      type: 'object',
      properties: {
        resumo: { type: 'string', description: 'Ex.: "14 vagas remotas novas: 2 ótimas (Python PJ, 9; React internacional, 8). 1 currículo enviado, 1 resposta: entrevista na Acme."' },
        destaques: { type: 'array', items: { type: 'integer' }, description: 'ids das vagas de emprego que valem a pena, da melhor para a pior' },
        inicio: { type: 'string', description: 'Começo do período (ISO): ultimo_relatorio_emprego de ler_criterios_emprego' },
      },
      required: ['resumo'],
    },
    rodar: async (a) => {
      if (typeof a.resumo !== 'string' || !a.resumo.trim()) throw new Error('resumo é obrigatório')
      const destaques = Array.isArray(a.destaques) ? a.destaques.filter((x): x is number => Number.isInteger(x)) : []
      const inicio = typeof a.inicio === 'string' && !Number.isNaN(Date.parse(a.inicio)) ? new Date(a.inicio).toISOString() : null
      const id = await salvarRelatorio({ inicio, resumo: a.resumo.trim(), destaques, area: 'empregos' })
      let avisos = 0
      if (destaques.length) {
        const melhor = await obterEmprego(destaques[0], await obterFiltrosEmprego())
        avisos = await avisarTodos({
          titulo: destaques.length === 1 ? '1 emprego remoto bom' : `${destaques.length} empregos remotos bons`,
          corpo: melhor ? `${melhor.titulo}${melhor.analise ? ` (nota ${melhor.analise.nota})` : ''}` : a.resumo.trim().slice(0, 140),
          url: '/relatorios?area=empregos',
          tag: `relatorio-emprego-${id}`,
        })
      }
      return { ok: true, relatorio_id: id, avisos_enviados: avisos }
    },
  },
  ver_relatorios_emprego: {
    descricao: 'Últimos relatórios das vagas de emprego.',
    esquema: { type: 'object', properties: { limite: { type: 'integer', minimum: 1, maximum: 20 } } },
    somenteLeitura: true,
    rodar: async (a) => listarRelatorios(inteiro(a.limite, 5, 20), 'empregos'),
  },
  listar_respostas_sem_classificar: {
    descricao: 'E-mails que chegaram sobre as candidaturas (de empresas ou avisos do LinkedIn) e ainda não foram classificados.',
    esquema: { type: 'object', properties: {} },
    somenteLeitura: true,
    rodar: async () => listarRespostasSemClassificar(30),
  },
  classificar_resposta: {
    descricao: 'Classifica uma resposta de e-mail e grava um resumo de 1 frase do que a empresa quer.',
    esquema: {
      type: 'object',
      properties: {
        resposta_id: { type: 'integer' },
        tipo: { type: 'string', enum: TIPOS },
        resumo: { type: 'string', description: 'Ex.: "Querem entrevista quinta às 15h; pedem para confirmar por e-mail."' },
      },
      required: ['resposta_id', 'tipo'],
    },
    rodar: async (a) => {
      if (!Number.isInteger(a.resposta_id) || !TIPOS.includes(a.tipo as TipoResposta)) throw new Error('Dados inválidos')
      const resumo = typeof a.resumo === 'string' && a.resumo.trim() ? a.resumo.trim().slice(0, 400) : null
      if (!(await classificarResposta(a.resposta_id as number, a.tipo as TipoResposta, resumo))) throw new Error('Resposta não encontrada')
      return { ok: true }
    },
  },
}

// Servidor MCP (Streamable HTTP, sem estado, só respostas JSON) com as ferramentas do Claude.
import { acessoValido } from '../lib/oauth.js'
import { obterFiltros } from '../lib/config.js'
import { listarVagas, listarSemAnalise, mudarStatus, obterVaga } from '../lib/vagas.js'
import { anotar, listarRelatorios, salvarAnalise, salvarRelatorio, salvarTraducao, ultimoRelatorio, validarAnalise } from '../lib/analise.js'
import { avisarTodos } from '../lib/push.js'
import { orcamentoEmReais, sugerirPreco } from '../lib/filtros.js'
import { haQuantoTempo, normalizar } from '../lib/texto.js'
import { STATUS, type Filtros, type Status, type Vaga } from '../lib/tipos.js'
import { origem } from './oauth.js'
import { COMO_FAZER_MOCKUP, FORMATO_PROPOSTA, PORTFOLIO } from '../lib/prompt.js'
import { idsDoGrupo, idDaVaga, idsSemProposta, salvarProposta, validarProposta, MAX_MOCKUPS } from '../lib/proposta.js'
import { FERRAMENTAS_EMPREGO } from './ferramentas-emprego.js'
import { FERRAMENTAS_PROSPECCAO } from './ferramentas-prospeccao.js'
import { listarEnvios, marcarPreenchida } from '../lib/envio.js'

const VERSOES = ['2025-11-25', '2025-06-18', '2025-03-26']

type Args = Record<string, unknown>
interface Ferramenta {
  descricao: string
  esquema: Record<string, unknown>
  somenteLeitura?: boolean
  rodar: (a: Args, ctx: { filtros: Filtros }) => Promise<unknown>
}

const inteiro = (x: unknown, padrao: number, max: number) =>
  Number.isInteger(x) && (x as number) > 0 ? Math.min(x as number, max) : padrao

/** Vaga no formato que o Claude lê (curto e sem campos internos). */
function compacta(v: Vaga, filtros: Filtros, descricaoInteira = true) {
  const reais = orcamentoEmReais(v, filtros.cotacaoDolar)
  const preco = sugerirPreco(v, filtros)
  return {
    id: v.id,
    titulo: v.titulo,
    descricao: descricaoInteira ? v.descricao : v.descricao.slice(0, 280),
    orcamento: v.orcamentoTexto,
    orcamento_max_em_reais: reais == null ? null : Math.round(reais),
    orcamento_em_reais: preco?.faixa ?? null,
    preco_regra_reais: preco?.preco ?? null,
    voce_recebe_reais: preco?.recebe ?? null,
    horas_que_cabem: preco?.horas ?? null,
    por_hora: v.porHora,
    habilidades: v.habilidades,
    pais: v.pais,
    propostas: v.propostas,
    pagamento_verificado: v.pagamentoVerificado,
    publicada: `${haQuantoTempo(v.publicadaEm)} (${v.publicadaEm})`,
    status: v.status,
    passa_no_filtro: v.combina,
    motivo_filtro: v.motivo,
    link: v.url,
    traducao_pt: v.traducao,
    analise: v.analise,
  }
}

const REGRA_DE_PRECO = (hora: number) =>
  `A Workana fica com 20% do que o cliente paga: o William recebe 80% do valor. ` +
  `Preço = o mínimo que o cliente ofereceu, em reais, já arredondado para um número bonito e vendável (campo preco_regra_reais); ` +
  `pode ir um pouco abaixo quando houver muita concorrência, mas sempre fechando num número redondo (ex.: 450, 750, 1.200, 2.500; nunca 1.347), e nunca acima do máximo dele. ` +
  `A hora do William vale R$ ${hora} LÍQUIDA: horas_que_cabem = (preço × 0,8) ÷ ${hora} (o campo voce_recebe_reais já traz preço × 0,8). ` +
  `Sem orçamento do cliente: preço = esforço × ${hora} ÷ 0,8, arredondado para cima num número bonito. ` +
  `Estime esforco_horas para o que o cliente pediu; se passar das horas que cabem, proponha em solucao o escopo que cabe nessas horas e diga o que fica para uma fase 2. ` +
  `Valor, prazo e validade nunca vão no texto da proposta.`

const FERRAMENTAS: Record<string, Ferramenta> = {
  ler_criterios: {
    descricao:
      'Lê o perfil do William, os critérios dele para dar nota às vagas, a cotação do dólar, quando foi o último relatório e quantas vagas esperam análise. Chame primeiro.',
    esquema: { type: 'object', properties: {} },
    somenteLeitura: true,
    rodar: async (_a, { filtros }) => ({
      perfil: filtros.perfil,
      criterios_de_nota: filtros.criterios,
      cotacao_dolar: filtros.cotacaoDolar,
      valor_hora_reais: filtros.valorHora,
      regra_de_preco: REGRA_DE_PRECO(filtros.valorHora),
      portfolio: PORTFOLIO,
      formato_da_proposta: FORMATO_PROPOSTA,
      como_fazer_mockup: COMO_FAZER_MOCKUP,
      propostas_a_fazer: (await idsSemProposta(50)).length,
      ultimo_relatorio: (await ultimoRelatorio())?.fim ?? null,
      vagas_sem_analise: (await listarSemAnalise(filtros, 200)).length,
      tambem_fazer:
        'Depois de registrar_relatorio da Workana, cuide das vagas de EMPREGO remoto do LinkedIn (é outro app): ler_criterios_emprego e siga como_registrar de lá, terminando com registrar_relatorio_emprego.',
      como_registrar:
        'Para cada vaga: registrar_analise com nota 0-10, resumo de 1 frase, pontos_bons, pontos_ruins, perguntas e solucao em tópicos curtos, etiquetas, esforco_horas, preco_sugerido_reais (siga regra_de_preco); a proposta NÃO vai aqui (é feita em registrar_proposta, só para as vagas que ele marcar como Interessa). Se a vaga estiver em espanhol, inglês ou outro idioma, mande também titulo_pt e descricao_pt traduzidos. No fim: registrar_relatorio.',
      propostas:
        'Depois das análises: listar_propostas_a_fazer e, para cada vaga, registrar_proposta com o texto (formato_da_proposta, usando portfolio), 1 a 3 anexos (como_fazer_mockup: escolha o tipo pela vaga, nem sempre é tela) e valor/prazo/horas separados (regra_de_preco). Antes de gravar, abra cada anexo num navegador no tamanho certo e confira se nada ficou cortado ou sobrando.',
    }),
  },
  listar_vagas_sem_analise: {
    descricao:
      'Vagas dos últimos 3 dias que ainda não têm análise (sem as descartadas), da mais recente para a mais antiga. Assim nenhuma vaga é analisada duas vezes.',
    esquema: { type: 'object', properties: { limite: { type: 'integer', minimum: 1, maximum: 50, description: 'Padrão 25' } } },
    somenteLeitura: true,
    rodar: async (a, { filtros }) => (await listarSemAnalise(filtros, inteiro(a.limite, 25, 50))).map((v) => compacta(v, filtros)),
  },
  buscar_vagas: {
    descricao: 'Procura vagas já gravadas: por texto no título, descrição ou obs, status, nota mínima ou etiqueta.',
    esquema: {
      type: 'object',
      properties: {
        texto: { type: 'string' },
        status: { type: 'string', enum: [...STATUS] },
        nota_minima: { type: 'integer', minimum: 0, maximum: 10 },
        etiqueta: { type: 'string' },
        limite: { type: 'integer', minimum: 1, maximum: 50 },
      },
    },
    somenteLeitura: true,
    rodar: async (a, { filtros }) => {
      const status = STATUS.includes(a.status as Status) ? (a.status as Status) : null
      const texto = typeof a.texto === 'string' ? normalizar(a.texto) : ''
      const notaMin = Number.isInteger(a.nota_minima) ? (a.nota_minima as number) : null
      const etiqueta = typeof a.etiqueta === 'string' ? normalizar(a.etiqueta) : ''
      const achadas = (await listarVagas(filtros, status, 500)).filter(
        (v) =>
          (!texto || normalizar(`${v.titulo} ${v.descricao} ${v.traducao?.titulo ?? ''} ${v.traducao?.descricao ?? ''} ${v.analise?.obs ?? ''}`).includes(texto)) &&
          (notaMin == null || (v.analise?.nota ?? -1) >= notaMin) &&
          (!etiqueta || (v.analise?.etiquetas ?? []).some((e) => e.includes(etiqueta))),
      )
      return achadas.slice(0, inteiro(a.limite, 20, 50)).map((v) => compacta(v, filtros, false))
    },
  },
  ver_vaga: {
    descricao: 'Mostra uma vaga inteira pelo id, com a análise se já tiver.',
    esquema: { type: 'object', properties: { vaga_id: { type: 'integer' } }, required: ['vaga_id'] },
    somenteLeitura: true,
    rodar: async (a, { filtros }) => {
      const v = Number.isInteger(a.vaga_id) ? await obterVaga(a.vaga_id as number, filtros) : null
      if (!v) throw new Error('Vaga não encontrada')
      return compacta(v, filtros)
    },
  },
  registrar_analise: {
    descricao:
      'Grava (ou refaz) a análise de uma vaga: nota, resumo, obs e etiquetas aparecem no app do William e servem de filtro.',
    esquema: {
      type: 'object',
      properties: {
        vaga_id: { type: 'integer' },
        nota: { type: 'integer', minimum: 0, maximum: 10, description: '0 = não vale a pena, 10 = perfeita para ele' },
        resumo: { type: 'string', description: 'Uma frase dizendo o porquê da nota' },
        pontos_bons: { type: 'array', items: { type: 'string' }, description: 'O que é bom na vaga para o William: frases curtas, uma ideia por item (até 6)' },
        pontos_ruins: { type: 'array', items: { type: 'string' }, description: 'O que é ruim ou arriscado: frases curtas, uma ideia por item (até 6)' },
        perguntas: { type: 'array', items: { type: 'string' }, description: 'Perguntas para fazer ao cliente (2 a 4)' },
        solucao: { type: 'string', description: 'Como resolveria, em 1 ou 2 frases' },
        obs: { type: 'string', description: 'Só o que não coube nos tópicos (opcional, curto)' },
        titulo_pt: { type: 'string', description: 'Se a vaga NÃO estiver em português: título traduzido para o português do Brasil' },
        descricao_pt: { type: 'string', description: 'Se a vaga NÃO estiver em português: descrição traduzida para o português do Brasil' },
        idioma_original: { type: 'string', description: 'es, en etc. quando traduzir' },
        etiquetas: { type: 'array', items: { type: 'string' }, description: 'Até 8, curtas. Ex.: boa-para-mim, rapida, cliente-arriscado, whatsapp-ia, integracao' },
        tipo: { type: 'string', description: 'Ex.: WhatsApp/IA, Integração, Sistema web, Automação, Site, Outro' },
        esforco_horas: { type: 'number', description: 'Horas para fazer o que o cliente pediu' },
        preco_sugerido_reais: { type: 'number', description: 'Em reais, pela regra_de_preco de ler_criterios: número redondo, o mínimo do cliente (preco_regra_reais) ou um pouco abaixo; a Workana fica com 20%' },
        risco: { type: 'string' },
        rascunho_proposta: { type: 'string', description: 'Só para nota 8 ou mais: proposta pronta para o William revisar, no formato_da_proposta de ler_criterios. SEM valor, prazo nem validade (ele coloca isso separado na Workana)' },
      },
      required: ['vaga_id', 'nota', 'resumo'],
    },
    rodar: async (a) => {
      const r = validarAnalise({
        vagaId: a.vaga_id as number,
        nota: a.nota as number,
        resumo: a.resumo as string,
        obs: a.obs as string,
        pontosBons: a.pontos_bons as string[],
        pontosRuins: a.pontos_ruins as string[],
        perguntas: a.perguntas as string[],
        solucao: a.solucao as string,
        etiquetas: a.etiquetas as string[],
        tipo: a.tipo as string,
        esforcoHoras: a.esforco_horas as number,
        precoSugerido: a.preco_sugerido_reais as number,
        risco: a.risco as string,
        rascunho: a.rascunho_proposta as string,
      })
      if (typeof r === 'string') throw new Error(r)
      if (!(await salvarAnalise(r))) throw new Error('Vaga não encontrada')
      let traduzida = false
      if (typeof a.titulo_pt === 'string' && a.titulo_pt.trim() && typeof a.descricao_pt === 'string' && a.descricao_pt.trim()) {
        traduzida = await salvarTraducao(r.vagaId, a.titulo_pt.trim(), a.descricao_pt.trim(), typeof a.idioma_original === 'string' ? a.idioma_original : null)
      }
      return { ok: true, vaga_id: r.vagaId, nota: r.nota, etiquetas: r.etiquetas, traduzida }
    },
  },
  traduzir_vaga: {
    descricao: 'Grava o título e a descrição de uma vaga traduzidos para o português do Brasil (para vagas em espanhol, inglês etc.).',
    esquema: {
      type: 'object',
      properties: {
        vaga_id: { type: 'integer' },
        titulo_pt: { type: 'string' },
        descricao_pt: { type: 'string' },
        idioma_original: { type: 'string', description: 'es, en etc.' },
      },
      required: ['vaga_id', 'titulo_pt', 'descricao_pt'],
    },
    rodar: async (a) => {
      if (!Number.isInteger(a.vaga_id) || typeof a.titulo_pt !== 'string' || typeof a.descricao_pt !== 'string') throw new Error('Dados inválidos')
      if (!(await salvarTraducao(a.vaga_id as number, a.titulo_pt.trim(), a.descricao_pt.trim(), typeof a.idioma_original === 'string' ? a.idioma_original : null))) {
        throw new Error('Vaga não encontrada')
      }
      return { ok: true }
    },
  },
  anotar_vaga: {
    descricao: 'Acrescenta uma observação (e etiquetas) numa vaga que já tem análise, sem mudar a nota.',
    esquema: {
      type: 'object',
      properties: { vaga_id: { type: 'integer' }, obs: { type: 'string' }, etiquetas: { type: 'array', items: { type: 'string' } } },
      required: ['vaga_id', 'obs'],
    },
    rodar: async (a) => {
      if (!Number.isInteger(a.vaga_id) || typeof a.obs !== 'string' || !a.obs.trim()) throw new Error('vaga_id e obs são obrigatórios')
      const etiquetas = Array.isArray(a.etiquetas) ? a.etiquetas.filter((e): e is string => typeof e === 'string') : []
      const r = await anotar(a.vaga_id as number, a.obs.trim(), etiquetas)
      if (r === 'sem_analise') throw new Error('Essa vaga ainda não tem análise: use registrar_analise primeiro')
      return { ok: true }
    },
  },
  listar_propostas_a_fazer: {
    descricao:
      'Vagas que o William marcou como "Interessa" e ainda não têm proposta pronta, ou em que ele pediu outra versão (vem o pedido e a proposta anterior). As da FILA de propostas, que ele mandou pelo app, vêm primeiro; com grupo, só as daquele grupo. Vem a vaga inteira com a análise.',
    esquema: {
      type: 'object',
      properties: {
        limite: { type: 'integer', minimum: 1, maximum: 20, description: 'Padrão 5' },
        vaga_id: { type: 'integer', description: 'Uma vaga só ("faça a proposta da vaga 123"): traz essa vaga mesmo que já tenha proposta' },
        grupo: { type: 'integer', description: 'Número do grupo que o William montou no app ("faça o grupo 3"): traz só as vagas desse grupo que ainda não têm proposta' },
      },
    },
    somenteLeitura: true,
    rodar: async (a, { filtros }) => {
      let ids
      if (Number.isInteger(a.vaga_id)) {
        const um = await idDaVaga(a.vaga_id as number)
        if (!um) throw new Error(`Vaga ${a.vaga_id} não existe`)
        ids = [um]
      } else if (Number.isInteger(a.grupo)) {
        const doGrupo = await idsDoGrupo(a.grupo as number)
        if (!doGrupo) throw new Error(`Grupo ${a.grupo} não existe`)
        ids = doGrupo.slice(0, inteiro(a.limite, 20, 20))
      } else ids = await idsSemProposta(inteiro(a.limite, 5, 20))
      const saida = []
      for (const i of ids) {
        const v = await obterVaga(i.id, filtros)
        if (v) saida.push({ ...compacta(v, filtros), pedido_de_mudanca: i.pedido, proposta_anterior: i.anterior })
      }
      return saida
    },
  },
  listar_envios: {
    descricao:
      'Envio com IA: propostas prontas que o William mandou para você preencher na Workana pelo Chrome, na ordem. Cada uma traz url_workana, o texto, valor_reais, prazo_dias e os links das imagens. Preencha o formulário e NÃO clique em Enviar: quem envia é ele.',
    esquema: { type: 'object', properties: { limite: { type: 'integer', minimum: 1, maximum: 20, description: 'Padrão 10' } } },
    somenteLeitura: true,
    rodar: async (a) => listarEnvios(inteiro(a.limite, 10, 20)),
  },
  marcar_preenchida: {
    descricao: 'Envio com IA: o formulário da proposta desta vaga ficou preenchido na Workana (falta o William clicar Enviar). Tira a vaga da fila de envio.',
    esquema: { type: 'object', properties: { vaga_id: { type: 'integer' } }, required: ['vaga_id'] },
    rodar: async (a) => {
      if (!Number.isInteger(a.vaga_id)) throw new Error('vaga_id é obrigatório')
      if (!(await marcarPreenchida(a.vaga_id as number))) throw new Error(`Vaga ${a.vaga_id} não está na fila de envio`)
      return { ok: true }
    },
  },
  marcar_enviada: {
    descricao: 'O William disse que já clicou Enviar na proposta desta vaga: ela vai para Enviadas no app.',
    esquema: { type: 'object', properties: { vaga_id: { type: 'integer' } }, required: ['vaga_id'] },
    rodar: async (a) => {
      if (!Number.isInteger(a.vaga_id)) throw new Error('vaga_id é obrigatório')
      const r = await mudarStatus(a.vaga_id as number, 'proposta_enviada')
      if (!r.ok) throw new Error(r.motivo === 'nao_encontrada' ? `Vaga ${a.vaga_id} não existe` : 'Essa vaga não está em Interessa')
      return { ok: true }
    },
  },
  registrar_proposta: {
    descricao:
      'Grava a proposta pronta de uma vaga: o texto para colar na Workana, os mockups em HTML (o app vira imagem para o William salvar) e valor, prazo e horas separados. Troca a anterior. Avisa no celular.',
    esquema: {
      type: 'object',
      properties: {
        vaga_id: { type: 'integer' },
        proposta: { type: 'string', description: 'Texto final no formato_da_proposta, no idioma da vaga, SEM valor, prazo nem validade' },
        proposta_pt: { type: 'string', description: 'Obrigatória quando a proposta não está em português: a mesma proposta traduzida para o português, só para o William ler' },
        mockups: {
          type: 'array',
          maxItems: MAX_MOCKUPS,
          description: '1 a 3 imagens (tela, diagrama do fluxo, estrutura, diagnóstico/plano ou exemplo da saída), seguindo como_fazer_mockup',
          items: {
            type: 'object',
            properties: {
              titulo: { type: 'string', description: 'Ex.: "Fluxo de rastreamento dos leads", "Estrutura de tags", "Exemplo do relatório mensal", "Tela do painel"' },
              formato: { type: 'string', enum: ['desktop', 'celular'] },
              html: { type: 'string', description: 'HTML completo e autocontido, sem script nem recurso externo' },
            },
            required: ['titulo', 'formato', 'html'],
          },
        },
        valor_reais: { type: 'number', description: 'Valor que o cliente paga, número redondo e vendável, pela regra_de_preco (a Workana fica com 20%)' },
        prazo_dias: { type: 'integer', minimum: 5, description: 'Prazo em dias, mínimo 5' },
        horas: { type: 'number', description: 'Horas que o escopo proposto leva' },
        observacao: { type: 'string', description: 'Opcional, só para o William: o que ficou para fase 2, riscos, o que conferir antes de enviar' },
      },
      required: ['vaga_id', 'proposta', 'mockups'],
    },
    rodar: async (a, { filtros }) => {
      const p = validarProposta(a)
      if (typeof p === 'string') throw new Error(p)
      if (!(await salvarProposta(p))) throw new Error('Vaga não encontrada')
      const v = await obterVaga(p.vagaId, filtros)
      const avisos = await avisarTodos({
        titulo: 'Proposta pronta',
        corpo: v ? v.titulo : 'Uma vaga em Interessa',
        url: `/vaga/${p.vagaId}`,
        tag: `proposta-${p.vagaId}`,
      })
      return { ok: true, vaga_id: p.vagaId, mockups: p.mockups.length, avisos_enviados: avisos }
    },
  },
  registrar_relatorio: {
    descricao:
      'Grava o resumo do período das vagas da WORKANA (tela Claude do app Workana). Se houver destaques (nota 8+), manda aviso no celular do William.',
    esquema: {
      type: 'object',
      properties: {
        resumo: { type: 'string', description: 'Ex.: "6 vagas novas: 1 excelente (Atendente WhatsApp, 9), 2 boas, 3 fracas."' },
        destaques: { type: 'array', items: { type: 'integer' }, description: 'ids das vagas que valem a pena, da melhor para a pior' },
        inicio: { type: 'string', description: 'Começo do período (ISO). Use ultimo_relatorio de ler_criterios.' },
      },
      required: ['resumo'],
    },
    rodar: async (a, { filtros }) => {
      if (typeof a.resumo !== 'string' || !a.resumo.trim()) throw new Error('resumo é obrigatório')
      const destaques = Array.isArray(a.destaques) ? a.destaques.filter((x): x is number => Number.isInteger(x)) : []
      const inicio = typeof a.inicio === 'string' && !Number.isNaN(Date.parse(a.inicio)) ? new Date(a.inicio).toISOString() : null
      const id = await salvarRelatorio({ inicio, resumo: a.resumo.trim(), destaques })
      let avisados = 0
      if (destaques.length) {
        const melhor = await obterVaga(destaques[0], filtros)
        const nome = melhor ? `${melhor.titulo}${melhor.analise ? ` (nota ${melhor.analise.nota})` : ''}` : ''
        avisados = await avisarTodos({
          titulo: destaques.length === 1 ? '1 vaga boa no último período' : `${destaques.length} vagas boas no último período`,
          corpo: nome || a.resumo.trim().slice(0, 140),
          url: '/relatorios',
          tag: `relatorio-${id}`,
        })
      }
      return { ok: true, relatorio_id: id, avisos_enviados: avisados }
    },
  },
  ver_relatorios: {
    descricao: 'Últimos relatórios gravados.',
    esquema: { type: 'object', properties: { limite: { type: 'integer', minimum: 1, maximum: 20 } } },
    somenteLeitura: true,
    rodar: async (a) => listarRelatorios(inteiro(a.limite, 5, 20)),
  },
}

for (const [nome, f] of Object.entries({ ...FERRAMENTAS_EMPREGO, ...FERRAMENTAS_PROSPECCAO })) FERRAMENTAS[nome] = { ...f, rodar: (a) => f.rodar(a) }

const resposta = (id: unknown, result: unknown) => ({ jsonrpc: '2.0', id, result })
const falha = (id: unknown, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } })

async function tratar(msg: { id?: unknown; method?: string; params?: Record<string, unknown> }, filtros: () => Promise<Filtros>) {
  const { id, method, params } = msg
  if (method === 'initialize') {
    const pedida = String(params?.protocolVersion ?? '')
    return resposta(id, {
      protocolVersion: VERSOES.includes(pedida) ? pedida : VERSOES[0],
      capabilities: { tools: {} },
      serverInfo: { name: 'monitor-vagas-workana', version: '1.0.0' },
      instructions:
        'Vagas de TI da Workana e vagas de emprego remoto do LinkedIn que o William acompanha. Workana: ler_criterios, listar_vagas_sem_analise, registrar_analise em cada uma. ' +
        'Workana depois: listar_propostas_a_fazer e registrar_proposta em cada uma; no fim registrar_relatorio. Empregos: ler_criterios_emprego, listar_candidaturas_a_preparar, listar_empregos_sem_analise, registrar_analise_emprego, listar_respostas_sem_classificar, classificar_resposta e no fim registrar_relatorio_emprego. ' +
        'Clientes locais: ler_prospeccao, procurar no Google Maps pelo Chrome, registrar_empresa_prospeccao em cada empresa e no fim concluir_busca_prospeccao.',
    })
  }
  if (method === 'ping') return resposta(id, {})
  if (method === 'tools/list') {
    return resposta(id, {
      tools: Object.entries(FERRAMENTAS).map(([name, f]) => ({
        name,
        description: f.descricao,
        inputSchema: f.esquema,
        annotations: { readOnlyHint: Boolean(f.somenteLeitura), destructiveHint: false, openWorldHint: false },
      })),
    })
  }
  if (method === 'tools/call') {
    const f = FERRAMENTAS[String(params?.name)]
    if (!f) return falha(id, -32602, 'Ferramenta desconhecida')
    try {
      const dado = await f.rodar((params?.arguments as Args) ?? {}, { filtros: await filtros() })
      return resposta(id, { content: [{ type: 'text', text: JSON.stringify(dado, null, 1) }] })
    } catch (e) {
      return resposta(id, { content: [{ type: 'text', text: (e as Error).message }], isError: true })
    }
  }
  return falha(id, -32601, 'Método não suportado')
}

export async function mcp(req: Request): Promise<Response> {
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!(await acessoValido(token))) {
    return new Response(JSON.stringify({ error: 'invalid_token' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer resource_metadata="${origem(req)}/.well-known/oauth-protected-resource"`,
      },
    })
  }
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  let corpo: unknown
  try {
    corpo = await req.json()
  } catch {
    return Response.json(falha(null, -32700, 'JSON inválido'), { status: 400 })
  }
  let cache: Filtros | null = null
  const filtros = async () => (cache ??= await obterFiltros())
  const lista = Array.isArray(corpo) ? corpo : [corpo]
  const saidas = []
  for (const m of lista as { id?: unknown; method?: string }[]) {
    if (m?.id === undefined || m.id === null) continue // notificação: não responde
    saidas.push(await tratar(m, filtros))
  }
  if (saidas.length === 0) return new Response(null, { status: 202 })
  return Response.json(Array.isArray(corpo) ? saidas : saidas[0], { headers: { 'Cache-Control': 'no-store' } })
}

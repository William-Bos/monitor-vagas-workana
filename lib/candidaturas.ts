// Candidaturas: o que o Claude prepara, o que o script do Gmail manda e as respostas que voltam.
import { db } from './db.js'
import { normalizar } from './texto.js'
import { avisarTodos } from './push.js'
import { curriculoHtml } from './curriculo.js'
import { NOME_RESPOSTA, type Candidatura, type RespostaEmail, type SituacaoCandidatura, type TipoResposta } from './tipos-emprego.js'

type Linha = Record<string, unknown>
const iso = (x: unknown) => (x == null ? null : new Date(x as string).toISOString())

export function paraCandidatura(l: Linha): Candidatura | null {
  if (l.c_id == null) return null
  return {
    id: Number(l.c_id),
    situacao: l.situacao as SituacaoCandidatura,
    para: (l.para as string) ?? null,
    assunto: (l.c_assunto as string) ?? null,
    corpo: (l.c_corpo as string) ?? null,
    curriculoMd: (l.c_curriculo as string) ?? null,
    enviarApos: iso(l.enviar_apos),
    enviadaEm: iso(l.enviada_em),
    erro: (l.c_erro as string) ?? null,
  }
}

export function paraResposta(l: Linha): RespostaEmail {
  return {
    id: Number(l.id),
    empregoId: l.emprego_id == null ? null : Number(l.emprego_id),
    de: l.de as string,
    assunto: l.assunto as string,
    trecho: l.trecho as string,
    recebidaEm: new Date(l.recebida_em as string).toISOString(),
    tipo: ((l.tipo ?? l.tipo_previsto) as TipoResposta) ?? 'outro',
    confirmada: l.tipo != null,
    resumo: (l.resumo as string) ?? null,
    vista: l.vista === true,
  }
}

const EMAIL_VALIDO = /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i

/**
 * Decide o que fazer com a candidatura de uma vaga marcada como "Quero":
 * sem e-mail e currículo prontos → espera o Claude; com e-mail de contato → fila do Gmail; sem → pelo site.
 * Chamado ao arrastar, quando o Claude grava a análise e quando a página da vaga revela um e-mail.
 */
export async function atualizarCandidatura(empregoId: number): Promise<SituacaoCandidatura | null> {
  const sql = db()
  const [l] = await sql`
    select c.situacao, e.email_contato, a.email_contato as a_email, a.email_assunto, a.email_corpo, a.curriculo_md
    from candidatura c join emprego e on e.id = c.emprego_id left join emprego_analise a on a.emprego_id = e.id
    where c.emprego_id = ${empregoId}`
  if (!l) return null
  const atual = l.situacao as SituacaoCandidatura
  if (atual === 'enviada' || atual === 'cancelada') return atual
  const email = [l.a_email, l.email_contato].find((x) => typeof x === 'string' && EMAIL_VALIDO.test(x)) as string | undefined
  const pronto = Boolean(l.curriculo_md && l.email_corpo && l.email_assunto)
  const situacao: SituacaoCandidatura = !pronto ? 'preparando' : email ? 'na_fila' : 'pelo_site'
  await sql`
    update candidatura set situacao = ${situacao}, para = ${email ?? null},
      assunto = ${l.email_assunto ?? null}, corpo = ${l.email_corpo ?? null}, curriculo_md = ${l.curriculo_md ?? null}
    where emprego_id = ${empregoId}`
  return situacao
}

export async function cancelarCandidatura(empregoId: number) {
  await db()`update candidatura set situacao = 'cancelada' where emprego_id = ${empregoId} and situacao <> 'enviada'`
}

// ---------- Análise do Claude ----------

export interface NovaAnaliseEmprego {
  empregoId: number
  nota: number
  resumo: string
  pontosBons?: string[]
  pontosRuins?: string[]
  etiquetas?: string[]
  contrato?: string | null
  emailContato?: string | null
  emailAssunto?: string | null
  emailCorpo?: string | null
  curriculoMd?: string | null
}

const CONTRATOS = ['pj', 'clt', 'freela', 'estagio', 'pj_ou_clt']
const lista = (x: unknown, max: number) =>
  Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string' && s.trim() !== '').map((s) => s.trim().slice(0, 300)).slice(0, max) : []
const texto = (x: unknown, max: number) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : null)

export function validarAnaliseEmprego(a: Partial<NovaAnaliseEmprego>): NovaAnaliseEmprego | string {
  if (!Number.isInteger(a.empregoId)) return 'emprego_id inválido'
  if (!Number.isInteger(a.nota) || a.nota! < 0 || a.nota! > 10) return 'nota precisa ser inteira de 0 a 10'
  if (typeof a.resumo !== 'string' || !a.resumo.trim()) return 'resumo é obrigatório'
  const email = texto(a.emailContato, 200)
  if (email && !EMAIL_VALIDO.test(email)) return 'email_contato inválido'
  return {
    empregoId: a.empregoId!,
    nota: a.nota!,
    resumo: a.resumo.trim().slice(0, 500),
    pontosBons: lista(a.pontosBons, 6),
    pontosRuins: lista(a.pontosRuins, 6),
    etiquetas: lista(a.etiquetas, 8).map((e) => normalizar(e).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).filter(Boolean),
    contrato: typeof a.contrato === 'string' && CONTRATOS.includes(a.contrato) ? a.contrato : null,
    emailContato: email,
    emailAssunto: texto(a.emailAssunto, 200),
    emailCorpo: texto(a.emailCorpo, 6000),
    curriculoMd: texto(a.curriculoMd, 20000),
  }
}

/** Grava (ou refaz) a análise; materiais já escritos não somem se a nova análise vier sem eles. */
export async function salvarAnaliseEmprego(a: NovaAnaliseEmprego): Promise<{ primeira: boolean } | null> {
  const sql = db()
  const [e] = await sql`select e.id, a.emprego_id as tinha from emprego e left join emprego_analise a on a.emprego_id = e.id where e.id = ${a.empregoId}`
  if (!e) return null
  await sql`
    insert into emprego_analise (emprego_id, nota, resumo, pontos_bons, pontos_ruins, etiquetas, contrato, email_contato, email_assunto, email_corpo, curriculo_md)
    values (${a.empregoId}, ${a.nota}, ${a.resumo}, ${a.pontosBons ?? []}, ${a.pontosRuins ?? []}, ${a.etiquetas ?? []}, ${a.contrato ?? null},
            ${a.emailContato ?? null}, ${a.emailAssunto ?? null}, ${a.emailCorpo ?? null}, ${a.curriculoMd ?? null})
    on conflict (emprego_id) do update set
      nota = excluded.nota, resumo = excluded.resumo, pontos_bons = excluded.pontos_bons, pontos_ruins = excluded.pontos_ruins,
      etiquetas = excluded.etiquetas, contrato = coalesce(excluded.contrato, emprego_analise.contrato),
      email_contato = coalesce(excluded.email_contato, emprego_analise.email_contato),
      email_assunto = coalesce(excluded.email_assunto, emprego_analise.email_assunto),
      email_corpo = coalesce(excluded.email_corpo, emprego_analise.email_corpo),
      curriculo_md = coalesce(excluded.curriculo_md, emprego_analise.curriculo_md),
      criada_em = now()`
  await atualizarCandidatura(a.empregoId)
  return { primeira: e.tinha == null }
}

/** Vagas marcadas como "Quero" que ainda esperam e-mail e currículo do Claude. */
export async function listarPreparando(): Promise<number[]> {
  const linhas = await db()`select emprego_id from candidatura where situacao = 'preparando' order by criada_em`
  return linhas.map((l) => Number(l.emprego_id))
}

// ---------- Script do Gmail ----------

export interface EnvioPendente {
  id: number
  para: string
  assunto: string
  corpo: string
  curriculoHtml: string
  nomeArquivo: string
}

/** Candidaturas na fila cujo tempo para desfazer já passou. */
export async function enviosPendentes(nome: string, agora = new Date()): Promise<EnvioPendente[]> {
  const linhas = await db()`
    select c.id, c.para, c.assunto, c.corpo, c.curriculo_md, e.empresa from candidatura c join emprego e on e.id = c.emprego_id
    where c.situacao = 'na_fila' and e.status = 'quero' and (c.enviar_apos is null or c.enviar_apos <= ${agora})
    order by c.enviar_apos limit 10`
  const arquivo = (empresa: string | null) =>
    `Curriculo ${nome || 'candidato'}${empresa ? ` - ${empresa}` : ''}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) + '.pdf'
  return linhas.map((l) => ({
    id: Number(l.id),
    para: l.para as string,
    assunto: l.assunto as string,
    corpo: l.corpo as string,
    curriculoHtml: curriculoHtml(l.curriculo_md as string, nome),
    nomeArquivo: arquivo(l.empresa as string | null),
  }))
}

/** O script conta como foi cada envio. Enviado → a vaga vai para "Enviadas". */
export async function registrarEnvios(envios: { id: number; thread?: string | null; erro?: string | null }[]): Promise<number> {
  const sql = db()
  let ok = 0
  for (const e of envios) {
    if (!Number.isInteger(e.id)) continue
    if (e.erro) {
      await sql`update candidatura set situacao = 'erro', erro = ${String(e.erro).slice(0, 500)} where id = ${e.id} and situacao = 'na_fila'`
      continue
    }
    const [c] = await sql`
      update candidatura set situacao = 'enviada', enviada_em = now(), gmail_thread = ${e.thread ?? null}, erro = null
      where id = ${e.id} and situacao = 'na_fila' returning emprego_id`
    if (!c) continue
    await sql`update emprego set status = 'enviada', atualizada_em = now() where id = ${c.emprego_id} and status = 'quero'`
    ok++
  }
  return ok
}

/** Conversas do Gmail para olhar se chegou resposta (até 60 dias depois do envio). */
export async function conversasParaAcompanhar(): Promise<{ id: number; thread: string; empresa: string | null }[]> {
  const linhas = await db()`
    select c.id, c.gmail_thread, e.empresa from candidatura c join emprego e on e.id = c.emprego_id
    where c.gmail_thread is not null and c.enviada_em > now() - interval '60 days' order by c.enviada_em desc limit 200`
  return linhas.map((l) => ({ id: Number(l.id), thread: l.gmail_thread as string, empresa: (l.empresa as string) ?? null }))
}

/** Empresas das candidaturas, para achar os e-mails de aviso do LinkedIn ("sua candidatura foi vista"). */
export async function empresasCandidatadas(): Promise<{ id: number; empresa: string }[]> {
  const linhas = await db()`
    select c.id, e.empresa from candidatura c join emprego e on e.id = c.emprego_id
    where c.situacao = 'enviada' and e.empresa is not null and c.enviada_em > now() - interval '60 days'`
  return linhas.map((l) => ({ id: Number(l.id), empresa: l.empresa as string }))
}

const REGRAS: [TipoResposta, RegExp][] = [
  ['recusa', /(infelizmente|nao (vamos|iremos) (seguir|prosseguir|avancar)|decidimos (seguir|prosseguir) com outr|outros candidatos|nao foi selecionad|unfortunately|not (to )?(move|moving) forward|other candidates|we (have )?decided to|regret to inform|position has been filled)/],
  ['entrevista', /(entrevista|bate[- ]papo|conversa (com|rapida)|agendar|disponibilidade|interview|schedule a (call|chat)|availability|calendly|meet\.google|zoom\.us)/],
  ['teste', /(teste tecnico|desafio tecnico|case tecnico|take[- ]home|coding challenge|technical (test|assessment|challenge)|hackerrank|codility)/],
  ['pedido_info', /(pretensao salarial|poderia (nos )?(enviar|informar)|precisamos de mais|salary expectations?|could you (send|share|provide)|portfolio|linkedin profile)/],
  ['visualizada', /(visualiz|foi vista|viewed your application|was viewed)/],
  ['recebida', /(recebemos (sua|seu)|candidatura (foi )?(enviada|recebida)|obrigad[oa] (pela|por) (sua )?candidatura|application (was )?(sent|received)|thank(s| you) for (applying|your application))/],
]

/** Palpite rápido pelo texto; o Claude confirma depois. */
export function classificarPorRegras(assunto: string, trecho: string): TipoResposta {
  const t = normalizar(`${assunto}\n${trecho}`)
  return REGRAS.find(([, re]) => re.test(t))?.[0] ?? 'outro'
}

export interface RespostaRecebida {
  candidaturaId?: number | null
  msg: string
  de: string
  assunto?: string
  trecho?: string
  data: string
}

/** Respostas que o script achou. As novas viram aviso no celular. */
export async function receberRespostas(respostas: RespostaRecebida[], opcoes: { avisar?: typeof avisarTodos } = {}): Promise<number> {
  const sql = db()
  const avisar = opcoes.avisar ?? avisarTodos
  let novas = 0
  for (const r of respostas.slice(0, 100)) {
    if (typeof r?.msg !== 'string' || !r.msg || typeof r.de !== 'string' || Number.isNaN(Date.parse(r.data))) continue
    const assunto = String(r.assunto ?? '').slice(0, 300)
    const trecho = String(r.trecho ?? '').slice(0, 2000)
    const candidaturaId = Number.isInteger(r.candidaturaId) ? r.candidaturaId! : null
    const tipo = classificarPorRegras(assunto, trecho)
    const [nova] = await sql`
      insert into resposta_email (candidatura_id, gmail_msg, de, assunto, trecho, recebida_em, tipo_previsto)
      select ${candidaturaId}, ${r.msg}, ${r.de.slice(0, 300)}, ${assunto}, ${trecho}, ${new Date(r.data)}, ${tipo}
      where ${candidaturaId}::bigint is null or exists (select 1 from candidatura where id = ${candidaturaId})
      on conflict (gmail_msg) do nothing returning id`
    if (!nova) continue
    novas++
    const [v] = candidaturaId
      ? await sql`select e.id, e.titulo, e.empresa from candidatura c join emprego e on e.id = c.emprego_id where c.id = ${candidaturaId}`
      : []
    await avisar({
      titulo: `${NOME_RESPOSTA[tipo]}${v?.empresa ? ` · ${v.empresa}` : ''}`,
      corpo: v ? `${v.titulo}: ${assunto}` : assunto || r.de,
      url: v ? `/empregos?vaga=${v.id}` : '/empregos',
      tag: `resposta-${nova.id}`,
    })
  }
  return novas
}

export async function listarRespostasSemClassificar(limite: number) {
  const linhas = await db()`
    select r.*, c.emprego_id, e.titulo, e.empresa from resposta_email r
    left join candidatura c on c.id = r.candidatura_id left join emprego e on e.id = c.emprego_id
    where r.tipo is null order by r.recebida_em desc limit ${limite}`
  return linhas.map((l) => ({ ...paraResposta(l), vaga: l.titulo ? `${l.titulo}${l.empresa ? ` · ${l.empresa}` : ''}` : null }))
}

export async function classificarResposta(id: number, tipo: TipoResposta, resumo: string | null): Promise<boolean> {
  const r = await db()`update resposta_email set tipo = ${tipo}, resumo = ${resumo} where id = ${id}`
  return r.count > 0
}

export async function marcarRespostasVistas(empregoId: number) {
  await db()`update resposta_email set vista = true where candidatura_id in (select id from candidatura where emprego_id = ${empregoId})`
}

export async function registrarContatoGmail() {
  const sql = db()
  await sql`insert into configuracao (chave, valor) values ('gmail_ultimo_contato', ${sql.json(new Date().toISOString())})
            on conflict (chave) do update set valor = excluded.valor`
}

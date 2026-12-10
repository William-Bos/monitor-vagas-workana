// Clientes locais: buscas pedidas pelo William e empresas que o Claude grava pelo conector.
import { db } from './db.js'
import {
  STATUS_EMPRESA, digitosTelefone, ehCelular,
  type BuscaProspeccao, type EmpresaProspeccao, type StatusEmpresa,
} from './tipos-prospeccao.js'

type Linha = Record<string, unknown>
const texto = (x: unknown, max: number) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : null)
const numero = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x.trim() && !Number.isNaN(Number(x.replace(',', '.'))) ? Number(x.replace(',', '.')) : null)
const iso = (x: unknown) => (x instanceof Date ? x.toISOString() : String(x))

function empresa(l: Linha): EmpresaProspeccao {
  return {
    id: Number(l.id),
    buscaId: Number(l.busca_id),
    nome: l.nome as string,
    ramo: (l.ramo as string) ?? null,
    bairro: (l.bairro as string) ?? null,
    endereco: (l.endereco as string) ?? null,
    telefone: l.telefone as string,
    telefoneDigitos: l.telefone_digitos as string,
    celular: Boolean(l.celular),
    nota: l.nota == null ? null : Number(l.nota),
    avaliacoes: l.avaliacoes == null ? null : Number(l.avaliacoes),
    site: (l.site as string) ?? null,
    linkMaps: (l.link_maps as string) ?? null,
    prioridade: Number(l.prioridade),
    diagnostico: l.diagnostico as string,
    solucao: l.solucao as string,
    mensagem: l.mensagem as string,
    proposta: l.proposta as string,
    status: l.status as StatusEmpresa,
    criadaEm: iso(l.criada_em),
    mudouEm: iso(l.mudou_em),
  }
}

function busca(l: Linha, empresas: EmpresaProspeccao[]): BuscaProspeccao {
  return {
    id: Number(l.id),
    cidade: l.cidade as string,
    ramo: l.ramo as string,
    quantidade: Number(l.quantidade),
    observacao: (l.observacao as string) ?? null,
    resumo: (l.resumo as string) ?? null,
    criadaEm: iso(l.criada_em),
    concluidaEm: l.concluida_em == null ? null : iso(l.concluida_em),
    empresas,
  }
}

export interface NovaBusca {
  cidade: string
  ramo: string
  quantidade: number
  observacao: string | null
}

export function validarBusca(a: Record<string, unknown> | null): NovaBusca | string {
  const cidade = texto(a?.cidade, 80)
  const ramo = texto(a?.ramo, 80)
  if (!cidade) return 'Diga a cidade (ou bairro)'
  if (!ramo) return 'Diga o tipo de negócio'
  const q = Number(a?.quantidade ?? 10)
  const quantidade = Number.isInteger(q) ? Math.min(Math.max(q, 1), 30) : 10
  return { cidade, ramo, quantidade, observacao: texto(a?.observacao, 500) }
}

export async function criarBusca(b: NovaBusca): Promise<BuscaProspeccao> {
  const [l] = await db()`
    insert into prospeccao_busca (cidade, ramo, quantidade, observacao)
    values (${b.cidade}, ${b.ramo}, ${b.quantidade}, ${b.observacao}) returning *`
  return busca(l, [])
}

/** Buscas da mais nova para a mais antiga, cada uma com as empresas por prioridade. */
export async function listarBuscas(limite = 30): Promise<BuscaProspeccao[]> {
  const buscas = await db()`select * from prospeccao_busca order by criada_em desc, id desc limit ${limite}`
  if (!buscas.length) return []
  const ids = buscas.map((b) => Number(b.id))
  const empresas = (await db()`
    select * from prospeccao_empresa where busca_id in ${db()(ids)}
    order by prioridade, (status = 'descartada'), avaliacoes desc nulls last, id`).map(empresa)
  return buscas.map((b) => busca(b, empresas.filter((e) => e.buscaId === Number(b.id))))
}

export async function obterBusca(id: number): Promise<BuscaProspeccao | null> {
  const [b] = await db()`select * from prospeccao_busca where id = ${id}`
  if (!b) return null
  const empresas = (await db()`select * from prospeccao_empresa where busca_id = ${id} order by prioridade, id`).map(empresa)
  return busca(b, empresas)
}

/** Buscas que o Claude ainda não terminou, da mais antiga para a mais nova. */
export async function buscasPendentes(): Promise<BuscaProspeccao[]> {
  const linhas = await db()`select * from prospeccao_busca where concluida_em is null order by criada_em, id limit 10`
  return linhas.map((l) => busca(l, []))
}

export async function telefonesGravados(): Promise<string[]> {
  return (await db()`select telefone_digitos from prospeccao_empresa order by id`).map((l) => l.telefone_digitos as string)
}

export async function apagarBusca(id: number): Promise<boolean> {
  return (await db()`delete from prospeccao_busca where id = ${id} returning id`).length > 0
}

export interface NovaEmpresa {
  buscaId: number
  nome: string
  ramo: string | null
  bairro: string | null
  endereco: string | null
  telefone: string
  digitos: string
  nota: number | null
  avaliacoes: number | null
  site: string | null
  linkMaps: string | null
  prioridade: number
  diagnostico: string
  solucao: string
  mensagem: string
  proposta: string
}

export function validarEmpresa(a: Record<string, unknown>): NovaEmpresa | string {
  const buscaId = Number(a.busca_id)
  if (!Number.isInteger(buscaId) || buscaId <= 0) return 'busca_id é obrigatório'
  const nome = texto(a.nome, 160)
  if (!nome) return 'nome é obrigatório'
  const telefone = texto(a.telefone, 40)
  const digitos = telefone ? digitosTelefone(telefone) : ''
  if (!telefone || digitos.length < 10 || digitos.length > 11) return 'Só grave empresas com telefone (DDD + número)'
  const obrigatorios = { diagnostico: 1200, solucao: 600, mensagem: 700, proposta: 2000 } as const
  const campos: Partial<Record<keyof typeof obrigatorios, string>> = {}
  for (const [campo, max] of Object.entries(obrigatorios) as [keyof typeof obrigatorios, number][]) {
    const v = texto(a[campo], max)
    if (!v) return `${campo} é obrigatório`
    campos[campo] = v
  }
  const p = Number(a.prioridade)
  const link = texto(a.link_maps, 600)
  const site = texto(a.site, 300)
  return {
    buscaId,
    nome,
    ramo: texto(a.ramo, 80),
    bairro: texto(a.bairro, 80),
    endereco: texto(a.endereco, 200),
    telefone,
    digitos,
    nota: numero(a.nota),
    avaliacoes: Number.isInteger(numero(a.avaliacoes)) ? (numero(a.avaliacoes) as number) : null,
    site,
    linkMaps: link && /^https:\/\/(www\.)?google\.[a-z.]+\/maps|^https:\/\/maps\.app\.goo\.gl\//.test(link) ? link : null,
    prioridade: Number.isInteger(p) ? Math.min(Math.max(p, 1), 5) : 3,
    diagnostico: campos.diagnostico!,
    solucao: campos.solucao!,
    mensagem: campos.mensagem!,
    proposta: campos.proposta!,
  }
}

/** Grava a empresa. Mesmo telefone já gravado (em qualquer busca) volta 'repetida'. */
export async function salvarEmpresa(e: NovaEmpresa): Promise<{ id: number } | 'repetida' | 'sem_busca'> {
  const [b] = await db()`select id from prospeccao_busca where id = ${e.buscaId}`
  if (!b) return 'sem_busca'
  const [l] = await db()`
    insert into prospeccao_empresa (busca_id, nome, ramo, bairro, endereco, telefone, telefone_digitos, celular, nota, avaliacoes,
      site, link_maps, prioridade, diagnostico, solucao, mensagem, proposta)
    values (${e.buscaId}, ${e.nome}, ${e.ramo}, ${e.bairro}, ${e.endereco}, ${e.telefone}, ${e.digitos}, ${ehCelular(e.digitos)},
      ${e.nota}, ${e.avaliacoes}, ${e.site}, ${e.linkMaps}, ${e.prioridade}, ${e.diagnostico}, ${e.solucao}, ${e.mensagem}, ${e.proposta})
    on conflict (telefone_digitos) do nothing returning id`
  return l ? { id: Number(l.id) } : 'repetida'
}

export async function concluirBusca(id: number, resumo: string): Promise<boolean> {
  return (await db()`update prospeccao_busca set concluida_em = now(), resumo = ${resumo} where id = ${id} returning id`).length > 0
}

export async function mudarStatusEmpresa(id: number, status: StatusEmpresa): Promise<boolean> {
  if (!STATUS_EMPRESA.includes(status)) return false
  return (await db()`update prospeccao_empresa set status = ${status}, mudou_em = now() where id = ${id} returning id`).length > 0
}

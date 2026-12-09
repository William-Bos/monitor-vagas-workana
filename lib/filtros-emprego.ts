import { normalizar } from './texto.js'
import type { BuscaLinkedin, Contrato, Emprego, FiltrosEmprego, Modalidade } from './tipos-emprego.js'

const TERMOS_BR = ['desenvolvedor python', 'desenvolvedor full stack', 'desenvolvedor back-end', 'desenvolvedor java', 'desenvolvedor react', 'automação rpa', 'desenvolvedor pj']
const TERMOS_GLOBAL = ['python developer', 'full stack developer', 'backend developer', 'java developer', 'react developer', 'automation engineer']

/**
 * Padrão: só remoto, no Brasil (em português) e em inglês na América Latina, onde aparecem as vagas de fora
 * que aceitam quem mora no Brasil (no "Worldwide" quase tudo é só para os EUA). Duas buscas Worldwide ficam de amostra.
 */
export const BUSCAS_PADRAO: BuscaLinkedin[] = [
  ...TERMOS_BR.map((termo) => ({ termo, local: 'Brasil', modalidades: ['remoto'] as Modalidade[] })),
  ...TERMOS_GLOBAL.map((termo) => ({ termo, local: 'América Latina', modalidades: ['remoto'] as Modalidade[] })),
  ...['python developer contract', 'full stack developer contractor'].map((termo) => ({ termo, local: 'Worldwide', modalidades: ['remoto'] as Modalidade[] })),
]

export const FILTROS_EMPREGO_PADRAO: FiltrosEmprego = {
  ativo: true,
  buscas: BUSCAS_PADRAO,
  palavras: [
    'desenvolvedor', 'developer', 'programador', 'engineer', 'engenheiro', 'dev', 'python', 'java', 'react', 'angular', 'full stack', 'fullstack',
    'back-end', 'backend', 'front-end', 'frontend', 'software', 'automação', 'automation', 'rpa', 'integração', 'integration', 'node', 'typescript', 'php',
  ],
  excluir: ['sênior', 'senior', 'sr.', 'sr ', 'staff', 'principal', 'lead', 'líder', 'head', 'gerente', 'manager', 'especialista', 'arquiteto', 'architect'],
  contratos: ['pj', 'freela', 'pj_ou_clt'],
  salarioMinimo: 0,
  curriculo: '',
  nome: '',
  atrasoEnvio: 10,
  criterios:
    'Só remoto. Prefiro PJ/contractor e freela; CLT vale menos. Vagas internacionais (pagas em dólar/euro) valem mais se a stack bater. ' +
    'Júnior ou pleno; sênior só se os requisitos forem realistas para mim. Nota alta para Python/FastAPI, Java/Spring, React/Angular, automação, integrações por API e IA/WhatsApp.',
}

const CONTRATOS: Contrato[] = ['pj', 'clt', 'freela', 'estagio', 'pj_ou_clt']
const MODALIDADES: Modalidade[] = ['remoto', 'hibrido', 'presencial']

const listaDeTextos = (x: unknown, max: number) =>
  Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter(Boolean))].slice(0, max) : null

export function completarFiltrosEmprego(salvo: Partial<FiltrosEmprego> | undefined): FiltrosEmprego {
  return { ...FILTROS_EMPREGO_PADRAO, ...(salvo ?? {}) }
}

/** Confere o que veio da tela de Ajustes. Devolve null se algo estiver errado. */
export function validarFiltrosEmprego(f: Partial<FiltrosEmprego> | null): FiltrosEmprego | null {
  if (!f || typeof f !== 'object') return null
  const buscas = Array.isArray(f.buscas)
    ? f.buscas
        .filter((b) => b && typeof b.termo === 'string' && b.termo.trim() && typeof b.local === 'string' && b.local.trim())
        .map((b) => ({
          termo: b.termo.trim().slice(0, 80),
          local: b.local.trim().slice(0, 80),
          modalidades: (Array.isArray(b.modalidades) ? b.modalidades : []).filter((m): m is Modalidade => MODALIDADES.includes(m)),
        }))
        .slice(0, 30)
    : null
  const palavras = listaDeTextos(f.palavras, 80)
  const excluir = listaDeTextos(f.excluir, 80)
  const contratos = Array.isArray(f.contratos) ? f.contratos.filter((c): c is Contrato => CONTRATOS.includes(c)) : null
  if (!buscas || !palavras || !excluir || !contratos) return null
  const numero = (x: unknown, min: number, max: number, padrao: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : padrao)
  return {
    ativo: f.ativo !== false,
    buscas,
    palavras,
    excluir,
    contratos,
    salarioMinimo: numero(f.salarioMinimo, 0, 1_000_000, 0),
    curriculo: typeof f.curriculo === 'string' ? f.curriculo.slice(0, 20000) : '',
    nome: typeof f.nome === 'string' ? f.nome.trim().slice(0, 80) : '',
    atrasoEnvio: Math.round(numero(f.atrasoEnvio, 0, 240, 10)),
    criterios: typeof f.criterios === 'string' ? f.criterios.slice(0, 3000) : '',
  }
}

const contem = (texto: string, termo: string) => {
  const t = normalizar(termo)
  return t.trim().length <= 3 ? new RegExp(`(^|[^a-z0-9])${t.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(texto) : texto.includes(t)
}

/** Passa nos filtros? Só remoto (quando dá para saber), título com uma palavra e sem as excluídas. */
export function avaliarEmprego(e: Pick<Emprego, 'titulo' | 'modalidade'>, f: FiltrosEmprego): { combina: boolean; motivo: string } {
  const titulo = normalizar(e.titulo)
  const excluida = f.excluir.find((p) => contem(titulo, p))
  if (excluida) return { combina: false, motivo: `título tem "${excluida.trim()}"` }
  if (e.modalidade && e.modalidade !== 'remoto') return { combina: false, motivo: e.modalidade === 'hibrido' ? 'híbrida' : 'presencial' }
  if (f.palavras.length && !f.palavras.some((p) => contem(titulo, p))) return { combina: false, motivo: 'fora dos cargos' }
  return { combina: true, motivo: '' }
}

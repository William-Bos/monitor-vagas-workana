import { json, protegido } from '../lib/http.js'
import { obterFiltros } from '../lib/config.js'
import { listarPropostas } from '../lib/proposta.js'
import { obterVagas } from '../lib/vagas.js'

/** Tela Propostas: tudo que o Claude deixou pronto, com a vaga de cada uma. */
export const GET = protegido(async () => {
  const [filtros, lista] = await Promise.all([obterFiltros(), listarPropostas()])
  const vagas = await obterVagas(lista.map((i) => i.vagaId), filtros)
  const itens = lista.flatMap((i) => {
    const vaga = vagas.get(i.vagaId)
    return vaga ? [{ vaga, proposta: i.proposta }] : []
  })
  return json({ itens })
})

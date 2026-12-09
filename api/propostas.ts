import { json, protegido } from '../lib/http.js'
import { obterFiltros } from '../lib/config.js'
import { listarPropostas } from '../lib/proposta.js'
import { obterVaga } from '../lib/vagas.js'

/** Tela Propostas: tudo que o Claude deixou pronto, com a vaga de cada uma. */
export const GET = protegido(async () => {
  const filtros = await obterFiltros()
  const itens = []
  for (const i of await listarPropostas()) {
    const vaga = await obterVaga(i.vagaId, filtros)
    if (vaga) itens.push({ vaga, proposta: i.proposta })
  }
  return json({ itens })
})

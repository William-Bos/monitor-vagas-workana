import { db, fecharDb } from '../lib/db.js'
import { migrar } from '../lib/migrar.js'

/** Recria o esquema de teste do zero. */
export async function bancoLimpo() {
  await fecharDb()
  await db().unsafe('drop schema if exists teste cascade')
  await migrar()
}

export async function limparTabelas() {
  await db()`truncate prospeccao_empresa, prospeccao_busca, resposta_email, candidatura, emprego_analise, emprego, execucao_linkedin, vaga, evento_status, vaga_analise, vaga_traducao, vaga_proposta, proposta_grupo, relatorio, oauth_cliente, oauth_codigo, oauth_token, inscricao_push, tentativa_login, execucao_robo restart identity cascade`
  await db()`delete from configuracao where chave in ('filtros', 'filtros_emprego')`
}

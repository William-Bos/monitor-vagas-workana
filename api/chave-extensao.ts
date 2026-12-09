import { json, protegido } from '../lib/http.js'
import { novaChaveExtensao, obterChaveExtensao } from '../lib/config.js'

export const GET = protegido(async () => json({ chave: await obterChaveExtensao() }))

/** Gera outra chave (a antiga para de funcionar). */
export const POST = protegido(async () => json({ chave: await novaChaveExtensao() }))

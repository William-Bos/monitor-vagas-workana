import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { json, protegido } from '../lib/http.js'
import { novaChaveGmail, obterChaveGmail } from '../lib/config.js'

const SCRIPT = fileURLToPath(new URL('../gmail/Codigo.gs', import.meta.url))

/** Chave e código do script do Gmail (para copiar nos Ajustes). */
export const GET = protegido(async () => json({ chave: await obterChaveGmail(), script: await readFile(SCRIPT, 'utf8') }))

/** Gera outra chave (a antiga para de funcionar). */
export const POST = protegido(async () => json({ chave: await novaChaveGmail() }))

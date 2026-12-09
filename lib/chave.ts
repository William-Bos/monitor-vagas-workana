import { createHash, timingSafeEqual } from 'node:crypto'
import { erro } from './http.js'

const h = (s: string) => createHash('sha256').update(s).digest()

/** Rotas de máquinas (extensão, script do Gmail): Authorization: Bearer <chave guardada no banco>. */
export function protegidoPorChave(obterChave: () => Promise<string>, nome: string, rota: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try {
      const recebida = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
      if (!recebida || !timingSafeEqual(h(recebida), h(await obterChave()))) return erro(`Chave ${nome} inválida`, 401)
      return await rota(req)
    } catch (e) {
      console.error(e)
      return erro('Erro no servidor', 500)
    }
  }
}

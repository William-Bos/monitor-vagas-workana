import { COOKIE, lerCookie, tokenValido } from './sessao.js'

export type Rota = (req: Request) => Promise<Response>

export function json(dado: unknown, status = 200, cabecalhos: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(dado), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cabecalhos },
  })
}

export const erro = (mensagem: string, status: number) => json({ erro: mensagem }, status)

export async function corpoJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T
  } catch {
    return null
  }
}

/** Só passa com o cookie de sessão válido. Erros viram 500 com mensagem simples. */
export function protegido(rota: Rota): Rota {
  return async (req) => {
    try {
      if (!(await tokenValido(lerCookie(req, COOKIE)))) return erro('Faça login', 401)
      return await rota(req)
    } catch (e) {
      console.error(e)
      return erro('Erro no servidor', 500)
    }
  }
}

export function aberto(rota: Rota): Rota {
  return async (req) => {
    try {
      return await rota(req)
    } catch (e) {
      console.error(e)
      return erro((e as Error).message.startsWith('APP_SENHA') ? (e as Error).message : 'Erro no servidor', 500)
    }
  }
}

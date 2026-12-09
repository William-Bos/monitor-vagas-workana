// Roda as funções de api/ localmente, do mesmo jeito que a Vercel chama (Request → Response).
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PORTA = Number(process.env.PORTA_API ?? 3001)
const pasta = fileURLToPath(new URL('../api/', import.meta.url))

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`)
  const nome = url.pathname.replace(/^\/api\//, '').replace(/[^a-z-]/g, '')
  const arquivo = `${pasta}${nome}.ts`
  if (!existsSync(arquivo)) {
    res.writeHead(404).end()
    return
  }
  const modulo = await import(arquivo)
  const rota = modulo[req.method ?? 'GET']
  if (!rota) {
    res.writeHead(405).end()
    return
  }
  const partes: Buffer[] = []
  for await (const p of req) partes.push(p as Buffer)
  const corpo = partes.length ? Buffer.concat(partes) : undefined
  const resposta: Response = await rota(
    new Request(url, { method: req.method, headers: req.headers as Record<string, string>, body: corpo }),
  )
  res.writeHead(resposta.status, Object.fromEntries(resposta.headers))
  res.end(Buffer.from(await resposta.arrayBuffer()))
}).listen(PORTA, () => console.log(`API local em http://localhost:${PORTA}`))

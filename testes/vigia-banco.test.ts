import { createServer, type Server, type Socket } from 'node:net'
import { afterAll, describe, expect, it } from 'vitest'
import { fecharDb, testarDb } from '../lib/db.js'

describe('vigia do banco', () => {
  const urlOriginal = process.env.DATABASE_URL
  afterAll(async () => {
    process.env.DATABASE_URL = urlOriginal
    await fecharDb()
  })

  it('responde ok com o banco de pé', async () => {
    expect(await testarDb()).toBe(true)
  })

  it('banco que aceita a conexão e nunca responde: desiste e reabre conexões novas', async () => {
    await fecharDb()
    const sockets: Socket[] = []
    const mudo: Server = createServer((s) => void sockets.push(s)) // aceita e fica calado, como o pooler preso
    await new Promise<void>((r) => mudo.listen(0, '127.0.0.1', r))
    const porta = (mudo.address() as { port: number }).port
    process.env.DATABASE_URL = `postgres://x:y@127.0.0.1:${porta}/z`
    const inicio = Date.now()
    expect(await testarDb(300)).toBe(false)
    expect(Date.now() - inicio).toBeLessThan(3000)
    // o pool preso foi descartado: com o banco de volta, a próxima consulta funciona
    process.env.DATABASE_URL = urlOriginal
    expect(await testarDb()).toBe(true)
    sockets.forEach((s) => s.destroy())
    await new Promise((r) => mudo.close(r))
  })
})

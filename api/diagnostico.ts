import { protegido } from '../lib/http.js'
import { db } from '../lib/db.js'

/** Mostra a última página que a extensão mandou e não deu para ler. Só com login. */
export const GET = protegido(async () => {
  const [l] = await db()`select valor from configuracao where chave = 'pagina_sem_vagas'`
  const v = l?.valor as { em: string; html: string } | undefined
  return new Response(v ? `<!-- ${v.em} -->\n${v.html}` : 'Nenhuma página guardada.', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  })
})

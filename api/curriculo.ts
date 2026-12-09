import { erro, protegido } from '../lib/http.js'
import { obterEmprego, obterFiltrosEmprego } from '../lib/empregos.js'
import { curriculoHtml } from '../lib/curriculo.js'

/** Currículo adaptado de uma vaga, pronto para imprimir/salvar em PDF (para as vagas sem e-mail). */
export const GET = protegido(async (req) => {
  const id = Number(new URL(req.url).searchParams.get('id'))
  const filtros = await obterFiltrosEmprego()
  const e = Number.isInteger(id) && id > 0 ? await obterEmprego(id, filtros) : null
  const md = e?.candidatura?.curriculoMd ?? e?.analise?.curriculoMd
  if (!md) return erro('Esse currículo ainda não foi escrito', 404)
  const html = curriculoHtml(md, filtros.nome).replace('</body>', '<script>addEventListener("load",()=>setTimeout(()=>print(),300))</script></body>')
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
})

// Não usa banco nem segredo: só mostra o que a Workana responde para o robô.
import { CABECALHOS, extrairVagas, urlLista } from '../lib/workana.js'

for (const [nome, cab] of [
  ['html', CABECALHOS],
  ['xhr', { ...CABECALHOS, Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }],
] as const) {
  const url = urlLista('pt', 1)
  try {
    const r = await fetch(url, { headers: cab })
    const corpo = await r.text()
    const { vagas, fonte } = extrairVagas(corpo)
    console.log(`\n=== ${nome}: HTTP ${r.status}, ${corpo.length} bytes, tipo ${r.headers.get('content-type')}`)
    console.log(`título da página: ${corpo.match(/<title>([^<]*)/i)?.[1]?.trim() ?? '-'}`)
    console.log(`marcas: cloudflare=${/cf-chl|challenge-platform|Just a moment/i.test(corpo)} results-initials=${corpo.includes('results-initials')} project-item=${corpo.includes('project-item')}`)
    console.log(`vagas lidas: ${vagas.length} (fonte: ${fonte})`)
    for (const v of vagas.slice(0, 2)) console.log(JSON.stringify({ ...v, descricao: v.descricao.slice(0, 200) }, null, 2))
    if (vagas.length === 0) {
      const i = corpo.search(/results|project/i)
      console.log('trecho:', corpo.slice(Math.max(0, i - 300), i + 1200).replace(/\s+/g, ' '))
    }
  } catch (e) {
    console.log(`=== ${nome}: erro ${(e as Error).message}`)
  }
}

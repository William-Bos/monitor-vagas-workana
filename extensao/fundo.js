// Cérebro da extensão: decide quando recarregar a aba e manda a página para o app.
// Ritmo padrão; o app pode mandar outro (intervalo) e coordena os 2 PCs para a Workana não ver
// leituras demais do mesmo lugar.
const MIN_MINUTOS = 3
const MAX_MINUTOS = 6
// Se a Workana bloquear o IP por excesso, espera sozinha e volta: 30 min, 1 h, 2 h, até 4 h.
const ESPERAS_WORKANA = [30, 60, 120, 240]
const URL_PADRAO = 'https://www.workana.com/jobs?category=it-programming&language=pt%2Cen%2Ces&publication=1d'

const ler = () => chrome.storage.local.get(null)
const gravar = (dados) => chrome.storage.local.set(dados)

async function chamarApp(metodo, corpo, consulta = '', rota = 'receber') {
  const { appUrl, chave } = await ler()
  if (!appUrl || !chave) throw new Error('Configure o endereço do app e a chave')
  const r = await fetch(`${appUrl.replace(/\/$/, '')}/api/${rota}${consulta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const dado = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(dado.erro || `App respondeu ${r.status}`)
  return dado
}

async function agendar(fixo) {
  const { intervalo } = await ler()
  const min = intervalo?.min >= 1 ? intervalo.min : MIN_MINUTOS
  const max = intervalo?.max >= min ? intervalo.max : MAX_MINUTOS
  const minutos = fixo ?? min + Math.random() * (max - min)
  chrome.alarms.create('proximo', { delayInMinutes: minutos })
  gravar({ proximaEm: Date.now() + minutos * 60000 })
}

async function abaVigia() {
  const { tabId } = await ler()
  if (tabId != null) {
    try {
      return await chrome.tabs.get(tabId)
    } catch {
      // a aba foi fechada ou o Chrome reabriu com outro número
    }
  }
  const [fixada] = await chrome.tabs.query({ pinned: true, url: 'https://www.workana.com/*' })
  if (fixada) await gravar({ tabId: fixada.id })
  return fixada || null
}

/** Abre (ou recarrega) a aba da lista, alternando entre os idiomas escolhidos no app. */
async function rodada() {
  const estado = await ler()
  if (!estado.ativo) return
  let urls = [URL_PADRAO]
  let detalhe = null
  try {
    const r = await chamarApp('GET', null, '?detalhe=1')
    urls = r.urls || urls
    detalhe = r.detalhe || null
    if (r.intervalo) await gravar({ intervalo: r.intervalo })
  } catch (e) {
    await gravar({ ultima: { em: Date.now(), erro: e.message } })
  }
  // O app pediu para pular esta (o outro PC acabou de olhar, ou a Workana pediu calma).
  if (!urls.length) {
    await agendar()
    return
  }
  const indice = ((estado.indice || 0) + 1) % urls.length
  const url = urls[indice]
  // Agenda a próxima ANTES de mexer na aba: se algo der erro aqui, a vigia não para de vez.
  await agendar()
  try {
    const aba = await abaVigia()
    if (aba) await chrome.tabs.update(aba.id, { url })
    else {
      const nova = await chrome.tabs.create({ url, pinned: true, active: false })
      await gravar({ tabId: nova.id })
    }
  } catch (e) {
    await gravar({ tabId: null, ultima: { em: Date.now(), erro: `Não consegui abrir a aba da Workana: ${e.message}` } })
    return
  }
  await gravar({ indice, detalhe: null })
  // Depois de ler a lista, abre a página de UMA vaga para pegar a descrição inteira (como alguém clicando nela).
  if (detalhe) {
    await gravar({ detalhe })
    // Antes da próxima olhada da lista (3 a 6 min), para não brigar pela mesma aba.
    chrome.alarms.create('detalhe', { delayInMinutes: 0.5 + Math.random() * 0.2 })
  }
}

async function abrirDetalhe() {
  const { ativo, detalhe } = await ler()
  if (!ativo || !detalhe) return
  const aba = await abaVigia()
  if (aba) await chrome.tabs.update(aba.id, { url: detalhe.url })
}

// ---------- LinkedIn (vagas de emprego) ----------
// Busca as páginas PÚBLICAS de vagas (as que abrem sem login), sem mandar cookie nenhum.
// Devagar: uma pesquisa a cada 25 a 40 minutos (a análise do Claude é a cada 3 h) e no máximo 1 página de vaga por rodada.
// Se o LinkedIn pedir para parar (429/999 ou tela de login), espera sozinha e tenta de novo
// mais tarde (30 min, 1 h, 2 h, até 4 h). Nenhuma conta é usada, então não há o que bloquear além do IP por um tempo.
const LI_MIN = 25
const LI_MAX = 40
const ESPERAS_MIN = [30, 60, 120, 240]
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

function agendarLinkedin(minutos) {
  chrome.alarms.create('linkedin', { delayInMinutes: minutos ?? LI_MIN + Math.random() * (LI_MAX - LI_MIN) })
}

async function buscarLinkedin(url) {
  const r = await fetch(url, { credentials: 'omit', headers: { 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8' } })
  if (r.status === 429 || r.status === 999 || (r.redirected && /authwall|login|checkpoint/.test(r.url))) {
    throw Object.assign(new Error(`LinkedIn pediu para ir mais devagar (${r.status})`), { bloqueio: true })
  }
  if (!r.ok && r.status !== 400) throw new Error(`LinkedIn respondeu ${r.status}`)
  return r.status === 400 ? '' : r.text()
}

/** Espera um tempo (cada vez maior) e tenta de novo sozinha. */
async function esperarLinkedin(motivo) {
  const { linkedinEsperas = 0 } = await ler()
  const minutos = ESPERAS_MIN[Math.min(linkedinEsperas, ESPERAS_MIN.length - 1)]
  const erro = `${motivo}. Tento de novo em ${minutos >= 60 ? `${minutos / 60} h` : `${minutos} min`}.`
  await gravar({ linkedinEsperas: linkedinEsperas + 1, linkedin: { em: Date.now(), erro } })
  agendarLinkedin(minutos)
  await chamarApp('POST', { erro }, '', 'receber-empregos').catch(() => {})
}

async function rodadaLinkedin() {
  const estado = await ler()
  if (!estado.ativo) return
  agendarLinkedin()
  let leitura
  try {
    leitura = (await chamarApp('GET', null, '', 'receber-empregos')).leitura
  } catch (e) {
    return gravar({ linkedin: { em: Date.now(), erro: e.message } })
  }
  if (!leitura) return gravar({ linkedin: { em: Date.now(), desligado: true } })
  try {
    const html = await buscarLinkedin(leitura.url)
    const r = await chamarApp('POST', { html, indice: leitura.indice }, '', 'receber-empregos')
    if (r.erro && /login|verifica/i.test(r.erro)) return esperarLinkedin('LinkedIn mostrou a tela de login')
    await gravar({ linkedinEsperas: 0, linkedin: { em: Date.now(), encontradas: r.encontradas, novas: r.novas, erro: r.erro } })
    const d = (leitura.detalhes || [])[0]
    if (d) {
      await esperar(6000 + Math.random() * 8000)
      const pagina = await buscarLinkedin(d.url)
      if (pagina) await chamarApp('POST', { html: pagina, detalheId: d.id }, '', 'receber-empregos').catch(() => {})
    }
  } catch (e) {
    if (e.bloqueio) return esperarLinkedin(e.message)
    await gravar({ linkedin: { em: Date.now(), erro: e.message } })
  }
}

async function ligar() {
  await gravar({ ativo: true, ultima: null, linkedinParado: false })
  chrome.action.setBadgeText({ text: '' })
  await rodada()
  // Não busca o LinkedIn na hora: ligar e desligar várias vezes não pode virar rajada de pedidos.
  const { linkedinEsperas = 0 } = await ler()
  if (!linkedinEsperas) agendarLinkedin(1 + Math.random() * 2)
  else if (!(await chrome.alarms.get('linkedin'))) agendarLinkedin(30)
}

async function pausar(motivo) {
  await gravar({ ativo: false, proximaEm: null })
  await chrome.alarms.clear('proximo')
  await chrome.alarms.clear('linkedin')
  chrome.action.setBadgeBackgroundColor({ color: '#e11d48' })
  chrome.action.setBadgeText({ text: motivo ? '!' : '' })
}

/** Cão de guarda: se a vigia está ligada mas a próxima olhada ficou para trás (alarme perdido), retoma. */
async function conferir() {
  const { ativo, proximaEm } = await ler()
  if (!ativo) return
  const alarme = await chrome.alarms.get('proximo')
  if (!alarme || !proximaEm || proximaEm < Date.now() - 2 * 60000) await rodada()
  if (!(await chrome.alarms.get('linkedin'))) agendarLinkedin(30)
}
chrome.alarms.create('guarda', { periodInMinutes: 5 })

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'guarda') conferir()
  if (a.name === 'proximo') rodada()
  if (a.name === 'detalhe') abrirDetalhe()
  if (a.name === 'linkedin') rodadaLinkedin()
})

chrome.runtime.onMessage.addListener((msg, remetente, responder) => {
  ;(async () => {
    const estado = await ler()
    if (msg.tipo === 'ligar') return ligar()
    if (msg.tipo === 'pausar') return pausar()
    if (msg.tipo === 'conferir') return conferir()
    // só vale a aba que a própria extensão abriu, e só com a vigia ligada
    if (!estado.ativo || remetente.tab?.id !== estado.tabId) return

    if (msg.tipo === 'verificacao') {
      const erro = 'A Workana pediu verificação. A vigia parou: resolva na aba fixada e ligue de novo.'
      await pausar(erro)
      await gravar({ ultima: { em: Date.now(), erro } })
      chrome.notifications.create({ type: 'basic', iconUrl: 'icone-128.png', title: 'Vigia de vagas parou', message: erro })
      await chamarApp('POST', { erro }).catch(() => {})
      return
    }

    if (msg.tipo === 'bloqueio') {
      const { workanaEsperas = 0 } = estado
      const minutos = ESPERAS_WORKANA[Math.min(workanaEsperas, ESPERAS_WORKANA.length - 1)]
      const erro = `A Workana pediu para ir mais devagar (bloqueio de IP por excesso). Tento de novo em ${minutos >= 60 ? `${minutos / 60} h` : `${minutos} min`}.`
      await gravar({ workanaEsperas: workanaEsperas + 1, detalhe: null, ultima: { em: Date.now(), erro } })
      await chrome.alarms.clear('detalhe')
      await agendar(minutos)
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' })
      chrome.action.setBadgeText({ text: '⏸' })
      await chamarApp('POST', { erro, bloqueio: minutos }).catch(() => {})
      return
    }

    if (msg.tipo === 'detalhe') {
      if (!estado.detalhe) return
      await chamarApp('POST', { html: msg.html, detalheId: estado.detalhe.id }).catch(() => {})
      await gravar({ detalhe: null })
      return
    }

    if (msg.tipo === 'pagina') {
      try {
        const r = await chamarApp('POST', { html: msg.html })
        await gravar({ workanaEsperas: 0, ultima: { em: Date.now(), encontradas: r.encontradas, novas: r.novas, erro: r.erro } })
        chrome.action.setBadgeBackgroundColor({ color: r.erro ? '#e11d48' : '#10b981' })
        chrome.action.setBadgeText({ text: r.erro ? '!' : r.novas ? String(r.novas) : '' })
      } catch (e) {
        await gravar({ ultima: { em: Date.now(), erro: e.message } })
        chrome.action.setBadgeBackgroundColor({ color: '#e11d48' })
        chrome.action.setBadgeText({ text: '!' })
      }
    }
  })().then(() => responder({ ok: true }))
  return true
})

// Chrome reabriu ou a extensão foi atualizada: se estava ligada, retoma.
chrome.runtime.onStartup.addListener(async () => {
  const { ativo } = await ler()
  if (ativo) agendar()
  if (ativo && !(await chrome.alarms.get('linkedin'))) agendarLinkedin()
})
chrome.runtime.onInstalled.addListener(async () => {
  const { ativo } = await ler()
  if (ativo) agendar()
  if (ativo && !(await chrome.alarms.get('linkedin'))) agendarLinkedin(30)
})

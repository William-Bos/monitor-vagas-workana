// Abrir o quadro já confere se a vigia travou (e retoma se precisar).
chrome.runtime.sendMessage({ tipo: 'conferir' }).catch(() => {})
const $ = (id) => document.getElementById(id)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function tempo(ms) {
  const min = Math.round((Date.now() - ms) / 60000)
  return min < 1 ? 'agora' : `há ${min} min`
}

async function mostrar() {
  const e = await chrome.storage.local.get(null)
  if (document.activeElement?.tagName !== 'INPUT') {
    $('appUrl').value = e.appUrl || e.rascunho_appUrl || ''
    $('chave').value = e.chave || e.rascunho_chave || ''
  }
  if (!e.appUrl || !e.chave) $('config').open = true
  const linhas = [e.ativo ? '🟢 Vigiando' : '⏸️ Pausada']
  if (e.ativo && e.proximaEm) linhas.push(`Próxima olhada em ${Math.max(0, Math.round((e.proximaEm - Date.now()) / 60000))} min`)
  if (e.ultima) {
    if (e.ultima.erro) linhas.push(`<span class="erro">${tempo(e.ultima.em)}: ${esc(e.ultima.erro)}</span>`)
    else linhas.push(`Última leitura ${tempo(e.ultima.em)}: ${e.ultima.encontradas} vagas, ${e.ultima.novas} novas`)
  }
  const li = e.linkedin
  if (li?.desligado) linhas.push('LinkedIn: desligado nos Ajustes do app')
  else if (li?.erro) linhas.push(`<span class="erro">LinkedIn ${tempo(li.em)}: ${esc(li.erro)}</span>`)
  else if (li) linhas.push(`LinkedIn ${tempo(li.em)}: ${li.encontradas} vagas, ${li.novas} novas`)
  $('situacao').innerHTML = linhas.join('<br>')
  $('alternar').textContent = e.ativo ? 'Pausar' : 'Ligar'
  $('alternar').className = e.ativo ? 'cinza' : 'verde'
}

$('alternar').onclick = async () => {
  const { ativo, appUrl, chave } = await chrome.storage.local.get(null)
  if (!ativo && (!appUrl || !chave)) {
    $('config').open = true
    $('msg').textContent = 'Preencha o endereço do app e a chave.'
    return
  }
  await chrome.runtime.sendMessage({ tipo: ativo ? 'pausar' : 'ligar' })
  setTimeout(mostrar, 300)
}

// guarda o que for digitado na hora, para não perder se a janelinha fechar
for (const id of ['appUrl', 'chave']) {
  $(id).addEventListener('input', () => chrome.storage.local.set({ [`rascunho_${id}`]: $(id).value }))
}

$('salvar').onclick = async () => {
  let url
  try {
    url = new URL($('appUrl').value.trim())
  } catch {
    $('msg').textContent = 'Endereço inválido.'
    return
  }
  if (url.protocol !== 'https:') {
    $('msg').textContent = 'Use o endereço com https://'
    return
  }
  if (!$('chave').value.trim()) {
    $('msg').textContent = 'Cole a chave que aparece nos Ajustes do app.'
    return
  }
  // salva antes de pedir permissão: o pedido pode fechar a janelinha
  await chrome.storage.local.set({ appUrl: url.origin, chave: $('chave').value.trim() })
  const origem = { origins: [`${url.origin}/*`] }
  if (!(await chrome.permissions.contains(origem))) {
    const ok = await chrome.permissions.request(origem)
    if (!ok) {
      $('msg').textContent = 'Sem a permissão a extensão não consegue falar com o app.'
      return
    }
  }
  $('msg').textContent = 'Salvo. Agora clique em Ligar.'
  mostrar()
}

mostrar()
setInterval(mostrar, 5000)

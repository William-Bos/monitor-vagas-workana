const $ = (id) => document.getElementById(id)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function tempo(ms) {
  const min = Math.round((Date.now() - ms) / 60000)
  return min < 1 ? 'agora' : `há ${min} min`
}

async function mostrar() {
  const e = await chrome.storage.local.get(null)
  $('appUrl').value = e.appUrl || ''
  $('chave').value = e.chave || ''
  if (!e.appUrl || !e.chave) $('config').open = true
  const linhas = [e.ativo ? '🟢 Vigiando' : '⏸️ Pausada']
  if (e.ativo && e.proximaEm) linhas.push(`Próxima olhada em ${Math.max(0, Math.round((e.proximaEm - Date.now()) / 60000))} min`)
  if (e.ultima) {
    if (e.ultima.erro) linhas.push(`<span class="erro">${tempo(e.ultima.em)}: ${esc(e.ultima.erro)}</span>`)
    else linhas.push(`Última leitura ${tempo(e.ultima.em)}: ${e.ultima.encontradas} vagas, ${e.ultima.novas} novas`)
  }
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
  // pede permissão só para o endereço do seu app
  const ok = await chrome.permissions.request({ origins: [`${url.origin}/*`] })
  if (!ok) {
    $('msg').textContent = 'Sem a permissão a extensão não consegue falar com o app.'
    return
  }
  await chrome.storage.local.set({ appUrl: url.origin, chave: $('chave').value.trim() })
  $('msg').textContent = 'Salvo.'
  mostrar()
}

mostrar()
setInterval(mostrar, 5000)

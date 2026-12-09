// Roda dentro da página de vagas da Workana, no seu Chrome.
// Só lê o que já está na tela e passa para a extensão. Não clica em nada.
;(() => {
  const ehLista = /^\/jobs/.test(location.pathname)
  const ehVaga = /^\/job\//.test(location.pathname)
  if (!ehLista && !ehVaga) return
  const ehVerificacao = () => /just a moment|um momento|attention required/i.test(document.title)

  if (ehVerificacao()) {
    // Se o próprio navegador passar sozinho, a página troca e este script roda de novo na página nova.
    setTimeout(() => {
      if (ehVerificacao()) chrome.runtime.sendMessage({ tipo: 'verificacao', url: location.href })
    }, 20000)
    return
  }
  // espera a lista terminar de montar
  setTimeout(() => {
    chrome.runtime.sendMessage({ tipo: ehLista ? 'pagina' : 'detalhe', html: document.documentElement.outerHTML, url: location.href })
  }, 2500)
})()

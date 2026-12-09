// Roda dentro da página de vagas da Workana, no seu Chrome.
// Só lê o que já está na tela e passa para a extensão. Não clica em nada.
;(() => {
  const ehLista = /^\/jobs/.test(location.pathname)
  const ehVaga = /^\/job\//.test(location.pathname)
  if (!ehLista && !ehVaga) return
  const ehVerificacao = () => /just a moment|um momento|attention required/i.test(document.title)
  // Bloqueio por excesso (Cloudflare 1015/1020, "you have been blocked", 429): a extensão espera sozinha.
  const texto = (document.body?.innerText || '').slice(0, 4000)
  const ehBloqueio =
    /access denied|rate limit|too many requests|429/i.test(document.title) ||
    /error 10(15|20)|you have been (rate limited|blocked)|you are being rate limited|too many requests|seu ip|your ip|tu ip/i.test(texto)
  if (ehBloqueio && !document.querySelector('.project-item')) {
    chrome.runtime.sendMessage({ tipo: 'bloqueio', url: location.href, titulo: document.title })
    return
  }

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

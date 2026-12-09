/**
 * Abre um site no NAVEGADOR (Safari/Chrome), fora do app instalado.
 * No iPhone, o app instalado abriria o link numa janelinha por cima; o esquema x-safari-https
 * (iOS 17+) manda direto para o Safari.
 */
export function abrirNoNavegador(url: string) {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
  const instalado = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  if (ios && instalado && url.startsWith('https://')) {
    window.location.href = 'x-safari-' + url
    return
  }
  window.open(url, '_blank', 'noopener')
}

/** Props para um <a> que abre no navegador de verdade. */
export const linkExterno = (url: string) => ({
  href: url,
  target: '_blank',
  rel: 'noreferrer',
  onClick: (e: { preventDefault: () => void }) => {
    e.preventDefault()
    abrirNoNavegador(url)
  },
})

export async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
  } catch {
    // navegadores antigos: copia por uma caixa de texto escondida
    const area = document.createElement('textarea')
    area.value = texto
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
}

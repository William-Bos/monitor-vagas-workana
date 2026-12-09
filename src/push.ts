import { api } from './api'

export function pushSuportado(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function ehIphone(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

export function instaladoNaTela(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

function chaveParaBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const bruto = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(new ArrayBuffer(bruto.length))
  for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i)
  return bytes
}

export async function inscricaoAtual(): Promise<PushSubscription | null> {
  if (!pushSuportado()) return null
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

export async function ativarAvisos(): Promise<void> {
  const permissao = await Notification.requestPermission()
  if (permissao !== 'granted') throw new Error('Você não permitiu notificações. Libere nas configurações do navegador.')
  const reg = await navigator.serviceWorker.ready
  const { chavePublica } = await api.chavePush()
  const inscricao =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(chavePublica) }))
  await api.inscrever(inscricao.toJSON())
}

export async function desativarAvisos(): Promise<void> {
  const inscricao = await inscricaoAtual()
  if (!inscricao) return
  await api.desinscrever(inscricao.endpoint)
  await inscricao.unsubscribe()
}

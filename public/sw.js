// Service worker: só cuida dos avisos. O app sempre busca dados novos na rede.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch {
    d = { titulo: 'Vaga nova', corpo: e.data ? e.data.text() : '' }
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Vaga nova na Workana', {
      body: d.corpo || '',
      tag: d.tag,
      icon: '/icone-192.png',
      badge: '/icone-192.png',
      data: { url: d.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || '/'
  e.waitUntil(
    (async () => {
      const abas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const aba of abas) {
        if ('focus' in aba) {
          await aba.focus()
          if ('navigate' in aba) await aba.navigate(url).catch(() => {})
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})

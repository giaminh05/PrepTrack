const worker = globalThis
const fallbackCache = 'preptrack-public-v1'

worker.addEventListener('install', event => {
  event.waitUntil(worker.caches.open(fallbackCache).then(cache => cache.add('/offline.html')))
})

worker.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await worker.caches.keys()
    await Promise.all(names
      .filter(name => name.startsWith('preptrack-public-') && name !== fallbackCache)
      .map(name => worker.caches.delete(name)))
    await worker.clients.claim()
  })())
})

worker.addEventListener('message', event => {
  if (event.data === 'activate-update') event.waitUntil(worker.skipWaiting())
})

worker.addEventListener('fetch', event => {
  if (event.request.mode === 'navigate' && new URL(event.request.url).origin === worker.location.origin) {
    event.respondWith(worker.fetch(event.request).catch(async () => (
      (await worker.caches.match('/offline.html')) ?? new Response('PrepTrack cần kết nối mạng', { status: 503 })
    )))
  }
})

worker.addEventListener('push', event => {
  if (!event.data) return
  let payload
  try { payload = event.data.json() } catch { return }
  if (typeof payload.title !== 'string' || typeof payload.body !== 'string' || typeof payload.tag !== 'string') return
  event.waitUntil(worker.registration.showNotification(payload.title, {
    body: payload.body, tag: payload.tag, icon: '/icon-192.png',
  }))
})

worker.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const path = new URL('/?view=alerts', worker.location.origin).href
    const windows = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const app = windows.find(client => client.url === path)
    if (app) await app.focus()
    else await worker.clients.openWindow(path)
  })())
})

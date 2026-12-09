const worker = globalThis
const fallbackCache = 'preptrack-public-v2'
const englishPushTitles = new Map([
  ['Sắp hết', 'Low stock'],
  ['Hũ đã bỏ', 'Jar discarded'],
  ['Hũ cần kiểm tra', 'Jar needs review'],
])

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
      (await worker.caches.match('/offline.html')) ?? new Response('PrepTrack · Offline', { status: 503 })
    )))
  }
})

async function recipientLanguage(recipient) {
  // Opens the same envelope as the app so a closed PWA can check a late notification.
  const db = await new Promise((resolve, reject) => {
    const request = worker.indexedDB.open('preptrack-device', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('state')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    const settings = db.transaction('state').objectStore('state')
    const [enrollment, language] = await Promise.all(['push', 'language'].map(key => new Promise((resolve, reject) => {
      const request = settings.get(key)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })))
    if (enrollment?.actorId !== recipient || enrollment.enrolledFor !== recipient) return null
    return language === 'en' ? 'en' : 'vi'
  } finally { db.close() }
}

worker.addEventListener('push', event => {
  if (!event.data) return
  let payload
  try { payload = event.data.json() } catch { return }
  if (typeof payload?.title !== 'string' || typeof payload.body !== 'string' || typeof payload.tag !== 'string'
    || typeof payload.recipient !== 'string' || !payload.recipient) return
  event.waitUntil((async () => {
    const language = await recipientLanguage(payload.recipient).catch(() => null)
    if (!language) return
    const title = language === 'en' ? englishPushTitles.get(payload.title) ?? payload.title : payload.title
    const body = language === 'en' ? payload.body.replace(/ · Cả hai tiệm$/, ' · Both stores') : payload.body
    await worker.registration.showNotification(title, { body, tag: payload.tag, icon: '/icon-192.png' })
  })())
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

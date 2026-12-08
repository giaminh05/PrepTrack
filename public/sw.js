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

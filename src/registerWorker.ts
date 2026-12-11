export function registerWorker(onUpdate: (activate: () => void) => void) {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  let reload = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reload) location.reload()
  })
  void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(registration => {
    const showUpdate = () => {
      if (registration.waiting && navigator.serviceWorker.controller) {
        onUpdate(() => {
          reload = true
          registration.waiting?.postMessage('activate-update')
        })
      }
    }
    showUpdate()
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', showUpdate)
    })
  }).catch(error => console.warn('PrepTrack service worker unavailable', error))
}

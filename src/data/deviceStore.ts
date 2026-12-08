// The service worker reads the push envelope from the same origin database.
function openDeviceStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('preptrack-device', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('state')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function readDevice<T>(key: string) {
  const db = await openDeviceStore()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const request = db.transaction('state').objectStore('state').get(key)
      request.onsuccess = () => resolve(request.result as T | undefined)
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

export async function updateDevice<T>(key: string, update: (current: T | undefined) => T | undefined) {
  const db = await openDeviceStore()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction('state', 'readwrite')
      const records = transaction.objectStore('state')
      const request = records.get(key)
      let changed: T | undefined
      request.onsuccess = () => {
        const current = request.result as T | undefined
        changed = update(current)
        if (changed === current) return
        if (changed === undefined) records.delete(key)
        else records.put(changed, key)
      }
      transaction.oncomplete = () => resolve(changed)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}

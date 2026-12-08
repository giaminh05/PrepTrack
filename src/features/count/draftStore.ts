type DraftRecord<T> = { id: string; value: T; expires: number }
const retention = 7 * 24 * 60 * 60 * 1000

function openDrafts(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('preptrack-count-drafts', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function loadDraft<T>(id: string): Promise<T | undefined> {
  const db = await openDrafts()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('drafts').objectStore('drafts').get(id)
      request.onsuccess = () => {
        const record = request.result as DraftRecord<T> | undefined
        resolve(record && record.expires > Date.now() ? record.value : undefined)
      }
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

export async function saveDraft<T>(id: string, value: T | null) {
  const db = await openDrafts()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('drafts', 'readwrite')
      const records = transaction.objectStore('drafts')
      if (value === null) records.delete(id)
      else records.put({ id, value, expires: Date.now() + retention })
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}

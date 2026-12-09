import type { DraftLine } from './countContract'

export type CountDraft = { id: string; businessDate: string; lines: DraftLine[] }
type DraftRecord = { id: string; value: CountDraft; expires: number }
type LegacyRecord = { id: string; value: Omit<CountDraft, 'businessDate'>; expires: number }
const retention = 7 * 24 * 60 * 60 * 1000

function openDrafts(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('preptrack-count-drafts', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function loadDraft(id: string): Promise<CountDraft | undefined> {
  const db = await openDrafts()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('drafts', 'readwrite')
      const records = transaction.objectStore('drafts')
      const request = records.get(id)
      let draft: CountDraft | undefined
      request.onsuccess = () => {
        const record = request.result as DraftRecord | undefined
        if (record && record.expires > Date.now()) {
          draft = record.value
          return
        }
        // Earlier builds used actor:store:date. Recover their newest unexpired draft.
        const prefix = id + ':'
        const cursor = records.openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'), 'prev')
        cursor.onsuccess = () => {
          const entry = cursor.result
          if (!entry) return
          const legacy = entry.value as LegacyRecord
          const businessDate = legacy.id.slice(prefix.length)
          if (!/^\d{4}-\d{2}-\d{2}$/.test(businessDate) || legacy.expires <= Date.now()) {
            entry.continue()
            return
          }
          draft = { ...legacy.value, businessDate }
          records.put({ id, value: draft, expires: legacy.expires })
          entry.delete()
        }
      }
      transaction.oncomplete = () => resolve(draft)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}

export async function saveDraft(id: string, value: CountDraft | null) {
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

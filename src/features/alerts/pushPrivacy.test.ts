import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from 'vitest'

const worker = readFileSync(new URL('../../../public/sw.js', import.meta.url), 'utf8')
type Enrollment = { actorId: string | null; enrolledFor: string | null } | undefined

async function receive(recipient: string | undefined, enrollment: Enrollment) {
  const shown: string[] = []
  let dispatch: ((event: unknown) => void) | undefined
  let lifetime: Promise<unknown> | undefined
  const read = () => {
    const request = { result: enrollment, onsuccess: () => {} }
    queueMicrotask(() => request.onsuccess())
    return request
  }
  const indexedDB = {
    open: () => {
      const request = { onsuccess: () => {}, result: {
        close: () => {}, transaction: () => ({ objectStore: () => ({ get: read }) }),
      } }
      queueMicrotask(() => request.onsuccess())
      return request
    },
  }
  runInNewContext(worker, {
    indexedDB,
    addEventListener(kind: string, handler: (event: unknown) => void) {
      if (kind === 'push') dispatch = handler
    },
    registration: { showNotification: async (title: string) => { shown.push(title) } },
  })
  dispatch?.({
    data: { json: () => ({ title: 'Sắp hết', body: 'Classic Milk Tea', tag: 'fixture', recipient }) },
    waitUntil: (value: Promise<unknown>) => { lifetime = value },
  })
  await lifetime
  return shown
}

test('late encrypted push content belongs to the active enrolled account only', async () => {
  expect(await receive('manager-a', { actorId: 'manager-a', enrolledFor: 'manager-a' })).toEqual(['Sắp hết'])
  expect(await receive('manager-a', { actorId: 'manager-b', enrolledFor: 'manager-b' })).toEqual([])
  expect(await receive('manager-a', { actorId: 'manager-a', enrolledFor: null })).toEqual([])
  expect(await receive('manager-a', undefined)).toEqual([])
  expect(await receive(undefined, { actorId: 'manager-a', enrolledFor: 'manager-a' })).toEqual([])
})

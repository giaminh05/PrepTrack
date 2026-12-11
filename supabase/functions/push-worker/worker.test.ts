import { expect, test } from 'vitest'
import { deliverPushBatch } from './worker'

test('a failed provider delivery records a retryable response on the claimed attempt', async () => {
  const recorded: unknown[] = []
  const attempts = await deliverPushBatch([{
    id: 'delivery', token: 'claim', tag: 'low:fixture', title: 'Sắp hết', body: 'Classic Milk Tea · Duluth',
    recipient: 'manager-fixture', endpoint: 'https://fcm.googleapis.com/fcm/send/synthetic', p256dh: 'fixture', auth: 'fixture',
  }], async () => { throw new Error('synthetic network interruption') },
  async (id, token, status) => { recorded.push({ id, token, status }) })
  expect(attempts).toBe(1)
  expect(recorded).toEqual([{ id: 'delivery', token: 'claim', status: 503 }])
})

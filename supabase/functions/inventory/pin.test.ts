import { expect, test, vi } from 'vitest'
import { inventoryHandler } from './handler'
import { createPinVerifier } from './pin'

const account = '00000000-0000-0000-0000-000000000073'
const fixtureVerifier = createPinVerifier('test-fixture-only-key-with-no-service-access')
const request = (pin?: string | number) => new Request('https://fixture.test/inventory', {
  method: 'POST', headers: { Authorization: 'Bearer sample' },
  body: JSON.stringify({ requestId: crypto.randomUUID(), action: 'submit_count', payload: { storeId: 'duluth' }, pin }),
})

test('the gateway sends only the PIN verifier to the database and preserves leading zeroes', async () => {
  const command = vi.fn(async () => ({ data: { status: 'committed' } }))
  const handler = inventoryHandler({ allowedOrigins: [], userId: async () => account, pinVerifier: fixtureVerifier, command })
  const response = await handler(request('0426'))
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  expect(command).toHaveBeenCalledExactlyOnceWith(
    account, expect.any(String), 'submit_count', { storeId: 'duluth' }, expect.stringMatching(/^[a-f0-9]{64}$/),
  )
  expect(await fixtureVerifier('0426')).not.toBe(await fixtureVerifier('426'))
})

test('PIN format and rate-limit responses are distinct from authentication failures', async () => {
  const command = vi.fn(async () => ({ data: { status: 'pin_locked' } }))
  const handler = inventoryHandler({ allowedOrigins: [], userId: async () => account, pinVerifier: fixtureVerifier, command })
  const malformed = await handler(request(426))
  expect(malformed.status).toBe(422)
  expect(await malformed.json()).toEqual({ code: 'pin_format' })
  expect(command).not.toHaveBeenCalled()
  const limited = await handler(request('0426'))
  expect(limited.status).toBe(429)
  expect(await limited.json()).toEqual({ code: 'pin_locked' })
})

test('custom SQLSTATE error codes for manager edits map to distinct HTTP 409/403 codes', async () => {
  for (const [sqlCode, httpStatus, bodyCode] of [
    ['42501', 403, 'permission'],
    ['PTP02', 409, 'has_stock'],
    ['PTP03', 409, 'duplicate_item'],
  ] as const) {
    const command = vi.fn(async () => ({ data: null, code: sqlCode }))
    const handler = inventoryHandler({ allowedOrigins: [], userId: async () => account, pinVerifier: fixtureVerifier, command })
    const response = await handler(request())
    expect(response.status).toBe(httpStatus)
    expect(await response.json()).toEqual({ code: bodyCode })
  }
})

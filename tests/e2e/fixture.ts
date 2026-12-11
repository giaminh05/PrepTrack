import type { Page } from '@playwright/test'
import type { Actor } from '../../supabase/functions/_shared/contracts'

const epoch = 1796742000
const item = { id: 'classic-milk-tea', name: 'Classic Milk Tea', category: 'Tea & Coffee', unit: 'L', units: ['L','qt'], prep: true }
export const person: Actor = { id: '00000000-0000-0000-0000-000000000001', name: 'Nhân viên mẫu', role: 'manager', stores: ['norcross','duluth'] }
export const duluthPhone: Actor = { id: '00000000-0000-0000-0000-000000000002', name: 'Duluth', role: 'staff',
  stores: ['duluth'], stationStoreId: 'duluth' }
export const fixtureInventory = {
  items: [item],
  stores: [
    { id: 'norcross', name: 'Norcross', timezone: 'America/New_York', today: '2026-12-08' },
    { id: 'duluth', name: 'Duluth', timezone: 'America/New_York', today: '2026-12-08' },
  ],
  areas: [
    { id: 'norcross-front', storeId: 'norcross', name: 'Tủ trước' },
    { id: 'norcross-back', storeId: 'norcross', name: 'Tủ sau' },
    { id: 'duluth-front', storeId: 'duluth', name: 'Tủ trước' },
    { id: 'duluth-back', storeId: 'duluth', name: 'Tủ sau' },
  ],
  stock: [],
}

type FixtureCommand = { requestId?: string; action: string; payload: Record<string, unknown>; pin?: string }
type Handler = (command: FixtureCommand) => unknown | undefined

export async function installFixture(page: Page, handler?: Handler, actor = person) {
  await page.route('**/__supabase/**', async route => {
    const url = new URL(route.request().url())
    const time = Math.max(epoch, Math.floor(Date.now() / 1000))
    const user = { id: actor.id, aud: 'authenticated', role: 'authenticated', email: 'fixture@example.test',
      app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-12-08T00:00:00Z' }
    const token = [
      Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
      Buffer.from(JSON.stringify({ sub: actor.id, aud: user.aud, role: user.role, exp: time + 3600 })).toString('base64url'),
      'fixture-signature',
    ].join('.')
    if (url.pathname.endsWith('/auth/v1/token')) {
      await route.fulfill({ json: { access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, user } })
      return
    }
    if (url.pathname.endsWith('/auth/v1/user')) { await route.fulfill({ json: user }); return }
    if (url.pathname.endsWith('/auth/v1/logout')) { await route.fulfill({ status: 204 }); return }
    const command = route.request().postDataJSON() as FixtureCommand
    const special = handler?.(command)
    const response = special ?? (command.action === 'read_context'
      ? { actor, staff: actor.role === 'manager' ? [actor] : [] }
      : command.action === 'read_inventory' ? fixtureInventory : [])
    const actual = response && typeof response === 'object' && 'apiResult' in response
      ? response.apiResult : { status: 'committed', value: response }
    const status = response && typeof response === 'object' && 'statusCode' in response
      ? Number(response.statusCode) : 200
    await route.fulfill({ status, json: actual })
  })
}

export async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Tiếng Việt', exact: true }).click()
  await page.getByLabel('Email').fill('fixture@example.test')
  await page.getByLabel('Mật khẩu').fill('fixture-password')
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).waitFor()
}

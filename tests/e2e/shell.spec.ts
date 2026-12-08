import { expect, test } from '@playwright/test'

test('phone navigation opens inventory and serves an installable app shell', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Kiểm kê' })).toBeVisible()
  const manifest = await request.get('/manifest.webmanifest')
  expect(manifest.ok()).toBe(true)
  expect((await manifest.json()).display).toBe('standalone')
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  const cachedPrivateResponse = await page.evaluate(async () => {
    await fetch('/private-probe')
    const cached = await caches.match(new URL('/private-probe', location.origin))
    return Boolean(cached)
  })
  expect(cachedPrivateResponse).toBe(false)
})

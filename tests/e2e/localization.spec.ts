import { expect, test } from '@playwright/test'
import { fixtureInventory, installFixture, login } from './fixture'

test.use({ timezoneId: 'Asia/Bangkok' })

test('switches languages without losing the count draft and shows Georgia time', async ({ page }) => {
  const stock = {
    id: 'test-stock', itemId: 'classic-milk-tea', storeId: 'norcross', areaId: 'norcross-back',
    jarId: null, quantity: '1', usable: '1', reserved: '0', revision: 1, label: null,
    countedAt: '2026-12-09T04:59:00Z',
  }
  await installFixture(page, command => command.action === 'read_inventory'
    ? { ...fixtureInventory, stock: [stock] } : undefined)
  await login(page)
  await page.getByRole('link', { name: 'Kiểm kê', exact: true }).click()
  await page.getByLabel('Classic Milk Tea số lượng').fill('0')
  await expect(page.getByText('Đã lưu bản nháp trên thiết bị')).toBeVisible()

  await page.getByRole('button', { name: 'English', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { name: 'Stock count', exact: true })).toBeVisible()
  await expect(page.getByLabel('Classic Milk Tea quantity')).toHaveValue('0')
  await expect(page.getByText('Draft saved on this device')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Classic Milk Tea quantity')).toHaveValue('0')
  await expect(page.getByRole('button', { name: 'English', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  const norcross = page.getByRole('button', { name: 'View Norcross stock' })
  await norcross.click()
  const lastCount = page.getByText(/^Stock last counted /)
  await expect(lastCount).toContainText('12/8/26')
  await expect(lastCount).toContainText('11:59 PM EST')
  await expect(page.getByText('Georgia time (ET)', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Tiếng Việt', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  await expect(page.getByRole('heading', { name: 'Tồn kho', exact: true })).toBeVisible()
})

test('a Georgia midnight refresh preserves the prior count during a connection failure', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-09T04:59:00Z'))
  let day = '2026-12-08'
  let disconnected = false
  let submitted: unknown
  await installFixture(page, command => {
    if (command.action === 'read_inventory') {
      if (disconnected) return { statusCode: 503, apiResult: { code: 'unavailable' } }
      return { ...fixtureInventory, stores: fixtureInventory.stores.map(store => ({ ...store, today: day })) }
    }
    if (command.action === 'submit_count') {
      submitted = command.payload
      return { id: 'prior-count', posted: 1, uncounted: 0, review: 0 }
    }
    return undefined
  })
  await login(page)
  await page.getByRole('link', { name: 'Kiểm kê', exact: true }).click()
  await page.getByLabel('Classic Milk Tea số lượng').fill('0')
  await expect(page.getByText('Đã lưu bản nháp trên thiết bị')).toBeVisible()

  day = '2026-12-09'
  disconnected = true
  await page.clock.setFixedTime(new Date('2026-12-09T05:00:01Z'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('button', { name: 'Thử lại', exact: true })).toBeVisible()
  await expect(page.getByLabel('Classic Milk Tea số lượng')).toHaveValue('0')
  disconnected = false
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Thử lại', exact: true })).toHaveCount(0)
  await page.reload()
  await expect(page.getByLabel('Classic Milk Tea số lượng')).toHaveValue('0')
  await page.getByRole('button', { name: 'Gửi kiểm kê' }).click()
  await expect(page.getByText('Đã gửi phiếu kiểm kê.')).toBeVisible()
  expect(submitted).toMatchObject({ businessDate: '2026-12-08' })
  await page.getByRole('button', { name: 'Mở phiếu mới' }).click()
  await expect(page.getByText('12/09/2026', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Chi nhánh thao tác')).toHaveValue('norcross')
})

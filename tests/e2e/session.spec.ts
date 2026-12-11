import { expect, test } from '@playwright/test'
import type { StockRow } from '../../supabase/functions/_shared/contracts'
import { duluthPhone, fixtureInventory, installFixture, login } from './fixture'

const twoStores = {
  ...fixtureInventory,
  stock: ['norcross', 'duluth'].map((storeId, index) => ({
    id: storeId + '-tea', storeId, areaId: storeId + '-back', itemId: 'classic-milk-tea', jarId: null,
    quantity: index === 0 ? '5' : '3', usable: index === 0 ? '5' : '3', reserved: '0',
    revision: 1, countedAt: null, label: null,
  })),
}

test('the Duluth phone shows only Duluth inventory even when the URL selects Norcross', async ({ page }) => {
  await installFixture(page, command => command.action === 'read_inventory' ? twoStores : undefined, duluthPhone)
  await login(page)
  await expect(page.getByRole('heading', { name: 'Tồn kho' })).toBeVisible()
  await page.goto('/?view=inventory&store=norcross')
  await expect(page.getByRole('group', { name: 'Chi nhánh xem tồn' })).toHaveCount(0)
  await expect(page.getByText('Norcross', { exact: true })).toHaveCount(0)
  await expect(page.getByText('3 L', { exact: true })).toBeVisible()
  await expect(page.getByText('5 L', { exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Kiểm kê Duluth', exact: true }).click()
  await expect(page).toHaveURL(/view=count&store=duluth/)
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
})

test('the manager can view either store and the combined inventory', async ({ page }) => {
  await installFixture(page, command => command.action === 'read_inventory' ? twoStores : undefined)
  await login(page)
  await expect(page.getByText('8 L', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Xem tồn Norcross' }).click()
  await expect(page.getByText('5 L', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Xem tồn Duluth' }).click()
  await expect(page.getByText('3 L', { exact: true })).toBeVisible()
})

test('combined inventory identifies the latest count separately for each store', async ({ page }) => {
  const stock = [...twoStores.stock.map(row => ({
    ...row, countedAt: row.storeId === 'norcross' ? '2026-12-08T18:00:00Z' : null,
  })), { ...twoStores.stock[0], id: 'norcross-older', areaId: 'norcross-front', countedAt: '2026-12-08T12:00:00Z' }]
  await installFixture(page, command => command.action === 'read_inventory' ? { ...twoStores, stock } : undefined)
  await login(page)
  await page.getByRole('button', { name: 'English', exact: true }).click()
  const timestamps = page.locator('.stock-meta')
  await expect(timestamps).toContainText('Norcross · Stock last counted 12/8/26, 1:00 PM EST')
  await expect(timestamps).toContainText('Duluth · No count on current stock')
  await page.getByRole('button', { name: 'View Duluth stock' }).click()
  await expect(timestamps).toHaveText('No count on current stock')
})

test('switching the prep store resets the form and keeps focus on the store selector', async ({ page }) => {
  await installFixture(page)
  await login(page)
  await page.getByRole('link', { name: 'Làm mẻ', exact: true }).click()
  const store = page.getByLabel('Chi nhánh thao tác')
  const quantity = page.getByLabel('Hũ 1 số lượng')
  await expect(store).toHaveValue('norcross')
  await quantity.fill('3')
  await store.focus()
  await store.selectOption('duluth')
  await expect(page.getByRole('heading', { name: 'Hũ đang có tại Duluth' })).toBeVisible()
  await expect(store).toBeFocused()
  await expect(quantity).toHaveValue('')
})

test('inventory distinguishes expired and held stock from quantities still usable today', async ({ page }) => {
  const jars: StockRow[] = [
    { id: 'expired', storeId: 'norcross', areaId: 'norcross-back', itemId: 'classic-milk-tea', jarId: 'jar-1',
      quantity: '1.5', usable: '0', reserved: '0', revision: 1, countedAt: null, label: {
        id: 'jar-1', itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', makerName: 'Quỳnh Anh',
        quantity: { value: '1.5', unitId: 'L' }, preparedOn: '2026-11-30', useBy: '2026-12-07', jarRef: 'H1', needsReview: false,
      } },
    { id: 'same-day', storeId: 'norcross', areaId: 'norcross-back', itemId: 'classic-milk-tea', jarId: 'jar-2',
      quantity: '3', usable: '3', reserved: '0', revision: 1, countedAt: null, label: {
        id: 'jar-2', itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', makerName: 'Quỳnh Anh',
        quantity: { value: '3', unitId: 'L' }, preparedOn: '2026-12-01', useBy: '2026-12-08', jarRef: 'H2', needsReview: false,
      } },
    { id: 'held', storeId: 'duluth', areaId: 'duluth-back', itemId: 'classic-milk-tea', jarId: 'jar-3',
      quantity: '2', usable: '0', reserved: '0', revision: 1, countedAt: null, label: {
        id: 'jar-3', itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', makerName: 'Quỳnh Anh',
        quantity: { value: '2', unitId: 'L' }, preparedOn: null, useBy: null, jarRef: 'H3', needsReview: true,
      } },
  ]
  await installFixture(page, command => command.action === 'read_inventory' ? { ...fixtureInventory, stock: jars } : undefined)
  await login(page)
  const row = page.locator('.item-row').filter({ hasText: 'Classic Milk Tea' })
  await expect(row).toContainText('Dùng được 3 L')
  await expect(row).toContainText('Thực có 6.5 L')
  await expect(row).toContainText('Hết hạn 1.5 L')
  await expect(row).toContainText('Tạm ngưng 2 L')
  await page.getByRole('button', { name: 'Xem tồn Duluth', exact: true }).tap()
  await expect(row).toContainText('Dùng được 0 L')
  await expect(row).toContainText('Tạm ngưng 2 L')
  await expect(row).not.toContainText('Hết hạn')
  await page.getByRole('button', { name: 'English', exact: true }).tap()
  await expect(row).toContainText('Usable 0 L')
  await expect(row).toContainText('2 L on hold')
})

test('signing out clears restricted views and permission notices link back to inventory', async ({ page }) => {
  await installFixture(page, undefined, duluthPhone)
  await login(page)
  await page.goto('/?view=staff')
  await expect(page.getByText('Tài khoản chưa có quyền thực hiện thao tác này.')).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Tồn kho', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tồn kho', exact: true })).toBeVisible()
  await page.goto('/?view=staff')
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
})

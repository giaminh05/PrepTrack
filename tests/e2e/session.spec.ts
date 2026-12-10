import { expect, test } from '@playwright/test'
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
  await expect(page.getByRole('heading', { name: 'Kiểm kê Duluth' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Chi nhánh xem tồn' })).toHaveCount(0)
  await expect(page.getByText('Norcross', { exact: true })).toHaveCount(0)
  await expect(page.getByText('3 L', { exact: true })).toBeVisible()
  await expect(page.getByText('5 L', { exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Mở phiếu kiểm kê' }).click()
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

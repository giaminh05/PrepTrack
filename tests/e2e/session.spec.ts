import { expect, test } from '@playwright/test'
import { duluthPhone, installFixture, login } from './fixture'

test('the Duluth phone can view both stores while its count action stays in Duluth', async ({ page }) => {
  await installFixture(page, undefined, duluthPhone)
  await login(page)
  await expect(page.getByRole('heading', { name: 'Tồn kho' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xem tồn Norcross' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xem tồn Duluth' })).toBeVisible()
  await page.getByRole('button', { name: 'Xem tồn Norcross' }).click()
  await expect(page.getByRole('heading', { name: 'Kiểm kê Duluth' })).toBeVisible()
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
})

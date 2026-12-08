import { expect, test } from '@playwright/test'
import { installFixture, login } from './fixture'

test('staff sign in and can view both store balances', async ({ page }) => {
  await installFixture(page)
  await login(page)
  await expect(page.getByRole('heading', { name: 'Tồn kho' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xem tồn Norcross' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xem tồn Duluth' })).toBeVisible()
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
})

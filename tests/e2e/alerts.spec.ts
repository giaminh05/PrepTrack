import { expect, test } from '@playwright/test'
import { installFixture, login } from './fixture'

test('manager configures a combined alert in the item unit', async ({ page }) => {
  let submitted: unknown
  await installFixture(page, command => {
    if (command.action === 'read_alerts') return { rules: [], alerts: [], issues: [] }
    if (command.action === 'set_threshold') { submitted = command.payload; return { id: 'threshold' } }
    return undefined
  })
  await login(page)
  await page.getByRole('link', { name: 'Cảnh báo' }).focus()
  await page.keyboard.press('Enter')
  const main = page.getByRole('main')
  await expect(main).toBeFocused()
  await expect(main).toHaveCSS('outline-style', 'none')
  await page.getByLabel('Phạm vi').selectOption('combined')
  await page.getByLabel('Ngưỡng sắp hết').fill('4')
  await page.getByRole('button', { name: 'Lưu ngưỡng' }).click()
  await expect(page.getByText('Đã lưu ngưỡng.')).toBeVisible()
  expect(submitted).toMatchObject({ itemId: 'classic-milk-tea', scope: 'combined', quantity: { value: '4', unitId: 'L' } })
})

test('manager can inspect and select configured thresholds', async ({ page }) => {
  await installFixture(page, command => command.action === 'read_alerts' ? {
    rules: [{ itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', scope: 'duluth', amount: '5', unit: 'L' }],
    alerts: [], issues: [],
  } : undefined)
  await login(page)
  await page.getByRole('link', { name: 'Cảnh báo' }).click()
  await page.getByText('Cài đặt cảnh báo').click()
  const rule = page.getByRole('button', { name: /Classic Milk Tea · Duluth.*5 L/ })
  await expect(rule).toBeVisible()
  await rule.click()
  await expect(page.getByLabel('Phạm vi')).toHaveValue('duluth')
  await expect(page.getByLabel('Ngưỡng sắp hết')).toHaveValue('5')
})

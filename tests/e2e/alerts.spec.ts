import { expect, test } from '@playwright/test'
import { installFixture, login } from './fixture'

test('manager configures a combined threshold from inventory edit and alerts shows no threshold form', async ({ page }) => {
  let submitted: unknown
  await installFixture(page, command => {
    if (command.action === 'read_alerts') return { rules: [], alerts: [], issues: [] }
    if (command.action === 'set_threshold') { submitted = command.payload; return { id: 'threshold' } }
    return undefined
  })
  await login(page)

  await page.getByRole('button', { name: 'Sửa Classic Milk Tea', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Đặt ngưỡng sắp hết', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Ngưỡng sắp hết · Classic Milk Tea' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Phạm vi').selectOption('combined')
  await dialog.getByLabel('Ngưỡng sắp hết').fill('4')
  await dialog.getByRole('button', { name: 'Lưu ngưỡng', exact: true }).click()
  await expect(page.getByText('Đã lưu ngưỡng.')).toBeVisible()
  expect(submitted).toMatchObject({ itemId: 'classic-milk-tea', scope: 'combined', quantity: { value: '4', unitId: 'L' } })

  await page.getByRole('link', { name: 'Cảnh báo' }).focus()
  await page.keyboard.press('Enter')
  const main = page.getByRole('main')
  await expect(main).toBeFocused()
  await expect(main).toHaveCSS('outline-style', 'none')
  await expect(main.getByText('Thông báo trên điện thoại')).toBeVisible()
  await expect(main.getByLabel('Ngưỡng sắp hết')).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Lưu ngưỡng' })).toHaveCount(0)
})

test('manager can inspect and select configured thresholds in the inventory threshold popup', async ({ page }) => {
  await installFixture(page, command => command.action === 'read_alerts' ? {
    rules: [{ itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', scope: 'duluth', amount: '5', unit: 'L' }],
    alerts: [], issues: [],
  } : undefined)
  await login(page)
  await page.getByRole('button', { name: 'Sửa Classic Milk Tea', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Đặt ngưỡng sắp hết', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Ngưỡng sắp hết · Classic Milk Tea' })
  const rule = dialog.getByRole('button', { name: /Duluth.*5 L/ })
  await expect(rule).toBeVisible()
  await rule.click()
  await expect(dialog.getByLabel('Phạm vi')).toHaveValue('duluth')
  await expect(dialog.getByLabel('Ngưỡng sắp hết')).toHaveValue('5')
})

import { expect, test } from '@playwright/test'
import { installFixture, login } from './fixture'

test('an explicit zero survives connectivity loss and is sent as a counted line', async ({ page, context }) => {
  const sent: unknown[] = []
  await installFixture(page, command => {
    if (command.action === 'submit_count') {
      sent.push(command.payload)
      return { id: 'report', posted: 1, uncounted: 0, review: 0 }
    }
    return undefined
  })
  await login(page)
  await page.getByRole('link', { name: 'Kiểm kê' }).click()
  await expect(page.getByLabel('Classic Milk Tea số lượng')).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Ghi 0 cho Classic Milk Tea' }).click()
  await expect(page.getByLabel('Classic Milk Tea số lượng')).toHaveValue('0')
  await expect(page.getByText('Đã lưu bản nháp trên thiết bị')).toBeVisible()
  await context.setOffline(false)
  await page.reload()
  await expect(page.getByLabel('Classic Milk Tea số lượng')).toHaveValue('0')
  await page.getByRole('button', { name: 'Gửi kiểm kê' }).click()
  await expect(page.getByText('Đã gửi phiếu kiểm kê.')).toBeVisible()
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ lines: [{ state: 'counted', quantity: { value: '0', unitId: 'L' } }] })
})

import { expect, test } from '@playwright/test'
import { fixtureInventory, installFixture, login } from './fixture'

test('a partial disposal with a lost response retries the same operation after reload', async ({ page }) => {
  const label = {
    id: 'jar-fixture', itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', makerName: 'Hà mẫu',
    quantity: { value: '3', unitId: 'L' }, preparedOn: '2026-11-25', useBy: '2026-12-02', jarRef: 'H101', needsReview: false,
  }
  const attempts: { requestId?: string; payload: Record<string, unknown> }[] = []
  await installFixture(page, command => {
    if (command.action === 'read_inventory') return { ...fixtureInventory, stock: [{
      id: 'stock-fixture', itemId: label.itemId, jarId: label.id, label, storeId: 'norcross',
      areaId: 'norcross-back', quantity: attempts.length ? '2' : '3', usable: '0', reserved: '0', revision: 1,
    }] }
    if (command.action !== 'report_jar') return undefined
    attempts.push({ requestId: command.requestId, payload: command.payload })
    return attempts.length === 1 ? { statusCode: 503, apiResult: { code: 'unavailable' } } : { id: 'logged-disposal' }
  })
  await login(page)
  await page.getByRole('link', { name: 'Làm mẻ' }).click()
  await page.getByRole('button', { name: 'Đã bỏ hũ' }).click()
  await page.getByLabel('Lượng thực bỏ').fill('1')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Chưa xác nhận đã lưu')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Đã bỏ hũ' })).toBeDisabled()
  await page.getByRole('button', { name: 'Thử gửi lại' }).click()
  await expect(page.getByText('Đã ghi nhận xử lý hũ.')).toBeVisible()
  expect(attempts).toHaveLength(2)
  expect(attempts[0]?.requestId).toBeTruthy()
  expect(attempts[1]).toEqual(attempts[0])
  expect(attempts[1]?.payload.quantity).toEqual({ value: '1', unitId: 'L' })
})

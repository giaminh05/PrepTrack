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
  await page.getByRole('link', { name: 'Kiểm kê', exact: true }).click()
  await expect(page.getByLabel('Classic Milk Tea số lượng')).toBeVisible()
  await context.setOffline(true)
  await page.getByLabel('Classic Milk Tea số lượng').fill('0')
  await expect(page.getByRole('button', { name: /Ghi 0/ })).toHaveCount(0)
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

test('a submitted count opens counted and uncounted lines without expanding the page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const detailRequests: unknown[] = []
  await installFixture(page, command => {
    if (command.action === 'read_counts') return [{
      id: 'report-1', storeId: 'norcross', actorName: 'Quỳnh Anh', businessDate: '2026-12-08',
      submittedAt: '2026-12-08T16:30:00Z', counted: 2, uncounted: 1, review: [],
    }]
    if (command.action === 'read_count') {
      detailRequests.push(command.payload)
      return [
        { id: 'one', item: 'Whole Milk', area: 'Khu chung', quantity: { value: '0', unitId: 'each' },
          jarRef: null, preparedOn: null, useBy: null },
        { id: 'two', item: 'Classic Milk Tea', area: 'Tủ sau', quantity: { value: '8', unitId: 'qt' },
          jarRef: 'H101', preparedOn: '2026-12-06', useBy: '2026-12-13' },
        { id: 'three', item: 'Mango', area: 'Tủ trước', quantity: null, jarRef: null, preparedOn: null, useBy: null },
      ]
    }
    return undefined
  })
  await login(page)
  await page.getByRole('link', { name: 'Kiểm kê', exact: true }).click()
  await page.getByRole('button', { name: 'Phiếu đã gửi', exact: true }).click()
  const report = page.getByRole('button', { name: /Quỳnh Anh/ })
  await expect(report).toContainText('2 đã đếm · 1 chưa đếm')
  expect(detailRequests).toEqual([])
  const original = await report.boundingBox()
  await report.click()
  const popup = page.getByRole('dialog', { name: 'Chi tiết phiếu kiểm kê' })
  await expect(popup).toContainText('Norcross · 12/08/2026')
  await expect(popup.getByRole('listitem').filter({ hasText: 'Whole Milk' })).toContainText('0 đv')
  await expect(popup.getByRole('listitem').filter({ hasText: 'Classic Milk Tea' })).toContainText('8 qt')
  await expect(popup).toContainText('Hạn dùng 12/13/2026')
  await popup.getByRole('button', { name: 'Chưa đếm 1' }).click()
  await expect(popup.getByRole('listitem')).toHaveCount(1)
  await expect(popup.getByRole('listitem')).toContainText('Mango')
  await expect(popup).toContainText('Tủ trước')
  await page.keyboard.press('Escape')
  await expect(popup).toHaveCount(0)
  await expect(report).toBeFocused()
  expect(await report.boundingBox()).toEqual(original)
  expect(detailRequests).toEqual([{ countId: 'report-1' }])
})

test('adding a jar groups it with its item, focuses the quantity and highlights the new row', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await installFixture(page)
  await login(page)
  await page.getByRole('link', { name: 'Kiểm kê', exact: true }).click()
  const item = page.locator('.count-item').filter({ hasText: 'Classic Milk Tea' })
  await expect(item.getByRole('combobox', { name: 'Vị trí', exact: true })).toBeVisible()
  await expect(page.getByLabel('Lọc theo vị trí', { exact: true })).toBeVisible()
  await expect(page.getByText('Vị trí và tùy chọn', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Cần kiểm tra', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Chỉ chưa đếm', exact: true }).click()
  await item.getByLabel('Classic Milk Tea số lượng').fill('1')
  await item.getByRole('button', { name: 'Thêm hũ' }).click()
  const added = item.getByLabel('Classic Milk Tea · Hũ 2 số lượng')
  await expect(added).toBeFocused()
  await expect(added).toBeInViewport({ ratio: 1 })
  await expect(item.locator('[data-new-jar="true"]')).toContainText('Hũ 2')
  await expect(item.getByRole('heading', { name: 'Classic Milk Tea' })).toHaveCount(1)
  await added.fill('2,5')
  const newRow = item.locator('.count-line').filter({ has: page.getByLabel('Classic Milk Tea · Hũ 2 số lượng') })
  await expect(newRow.getByLabel('Hạn dùng', { exact: true })).toBeVisible()
  await expect(item.getByLabel('Classic Milk Tea · Hũ 1 số lượng')).toHaveValue('1')
})

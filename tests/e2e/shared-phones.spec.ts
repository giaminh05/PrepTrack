import { expect, test } from '@playwright/test'
import { duluthPhone, installFixture, login } from './fixture'

test('a store phone stays locked to its own store and attributes the reported count to the PIN', async ({ page }) => {
  const writes: unknown[] = []
  await installFixture(page, command => {
    if (command.action !== 'submit_count') return undefined
    writes.push(command.payload)
    expect(command.pin).toBe('0426')
    return { apiResult: { status: 'committed', actorName: 'Quỳnh Anh', value: { id: 'sample' } } }
  }, duluthPhone)
  await login(page)
  await page.goto('/?view=count&store=norcross')
  await expect(page.locator('.count-heading')).toContainText('Duluth')
  await expect(page.getByLabel('Chi nhánh thao tác')).toHaveCount(0)
  await page.getByLabel('Classic Milk Tea số lượng').fill('0')
  await page.getByRole('button', { name: 'Gửi kiểm kê', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Nhập PIN nhân viên' })
  expect(writes).toEqual([])
  const pin = dialog.getByLabel('PIN 4 số')
  await expect(pin).toHaveAttribute('type', 'text')
  await expect(pin).toHaveAttribute('autocomplete', 'off')
  await expect(pin).toHaveAttribute('inputmode', 'numeric')
  await expect(dialog.locator('form')).toHaveAttribute('autocomplete', 'off')
  await pin.fill('0426')
  await expect(pin).toHaveValue('••••')
  await pin.press('ArrowLeft')
  await pin.press('Backspace')
  await expect(pin).toHaveValue('•••')
  await pin.press('2')
  await expect(pin).toHaveValue('••••')
  await dialog.getByRole('button', { name: 'Gửi kiểm kê' }).click()
  await expect(page.getByText('Người gửi phiếu Quỳnh Anh')).toBeVisible()
  expect(writes).toHaveLength(1)
  expect(writes[0]).toMatchObject({ storeId: 'duluth', lines: [{ quantity: { value: '0' } }] })

  await page.goto('/?view=staff')
  await expect(page.getByText('Tài khoản chưa có quyền thực hiện thao tác này.')).toBeVisible()
  await expect(page.getByLabel('Tên nhân viên')).toHaveCount(0)
})

test('the manager can create, reset and disable an employee PIN', async ({ page }) => {
  let employee: { id: string; name: string; pinEnabled: boolean } | undefined
  await installFixture(page, command => {
    if (command.action === 'read_staff') return employee ? [employee] : []
    if (command.action === 'create_staff') {
      expect(command.pin).toBe('0426')
      expect(command.payload).toEqual({ name: 'Quỳnh Anh' })
      employee = { id: 'new-employee', name: 'Quỳnh Anh', pinEnabled: true }
      return { id: employee.id }
    }
    if (command.action === 'reset_staff_pin') {
      expect(command.pin).toBe('0831')
      expect(command.payload).toEqual({ staffId: 'new-employee' })
      return { id: 'new-employee' }
    }
    if (command.action === 'revoke_staff_pin' && employee) {
      employee.pinEnabled = false
      return { id: employee.id }
    }
    return undefined
  })
  await login(page)
  await page.getByRole('link', { name: 'Nhân viên và PIN' }).click()
  await page.getByLabel('Tên nhân viên').fill('Quỳnh Anh')
  await page.getByLabel('PIN 4 số').fill('0426')
  await page.getByRole('button', { name: 'Thêm nhân viên' }).click()
  const employeeCard = page.getByRole('article').filter({ hasText: 'Quỳnh Anh' })
  await expect(employeeCard).toContainText('Có PIN')
  await expect(page.getByLabel('PIN 4 số')).toHaveValue('')
  await employeeCard.getByRole('button', { name: 'Đặt PIN' }).click()
  const dialog = page.getByRole('dialog', { name: 'Đặt PIN cho Quỳnh Anh' })
  await dialog.getByLabel('PIN 4 số').fill('0831')
  await dialog.getByRole('button', { name: 'Lưu PIN' }).click()
  await expect(page.getByText('Đã cập nhật PIN của Quỳnh Anh')).toBeVisible()
  await employeeCard.getByRole('button', { name: 'Tắt PIN' }).click()
  await expect(employeeCard).toContainText('Chưa có PIN')
})

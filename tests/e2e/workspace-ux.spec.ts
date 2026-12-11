import { expect, test } from '@playwright/test'
import { fixtureInventory, installFixture, login } from './fixture'

const inventory = {
  ...fixtureInventory,
  items: [{ id: 'whole-milk', name: 'Whole Milk', category: 'Milk & Dairy', prep: false, unit: 'each', units: ['each'] },
    ...fixtureInventory.items],
  lowFlags: [{ itemId: 'classic-milk-tea', scope: 'duluth' }],
}

test('all inventory scopes share one row at 320 pixels with phone-sized controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await installFixture(page, command => command.action === 'read_inventory' ? inventory : undefined)
  await login(page)
  const scopes = page.locator('.stock-scope button')
  await expect(scopes).toHaveCount(3)
  await page.getByRole('button', { name: 'English', exact: true }).click()
  const buttons = await scopes.evaluateAll(elements => elements.map(element => {
    const { top, width, height } = element.getBoundingClientRect()
    return { top, width, height }
  }))
  expect(new Set(buttons.map(button => button.top)).size).toBe(1)
  expect(buttons.every(button => button.width >= 44 && button.height >= 44)).toBe(true)
})

test('low stock can be isolated and a count opens directly at the selected store', async ({ page }) => {
  await installFixture(page, command => command.action === 'read_inventory' ? inventory : undefined)
  await login(page)
  await page.getByRole('button', { name: 'Xem tồn Duluth' }).click()
  await page.getByRole('button', { name: 'Chỉ món sắp hết' }).click()
  await expect(page.getByText('Classic Milk Tea', { exact: true })).toBeVisible()
  await expect(page.getByText('Whole Milk', { exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Kiểm kê Duluth', exact: true }).click()
  await expect(page.getByLabel('Chi nhánh thao tác')).toHaveValue('duluth')
  await page.getByLabel('Whole Milk số lượng').fill('1')
  await expect(page.getByText('Đã lưu bản nháp trên thiết bị')).toBeVisible()
  await page.getByLabel('Chi nhánh thao tác').selectOption('norcross')
  await page.getByLabel('Whole Milk số lượng').fill('3')
  await expect(page.getByText('Đã lưu bản nháp trên thiết bị')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Chi nhánh thao tác')).toHaveValue('norcross')
  await expect(page.getByLabel('Whole Milk số lượng')).toHaveValue('3')
  await page.getByLabel('Chi nhánh thao tác').selectOption('duluth')
  await expect(page.getByLabel('Whole Milk số lượng')).toHaveValue('1')
})

test('search never submits a count and an invalid collapsed quantity is reopened for correction', async ({ page }) => {
  const submissions: unknown[] = []
  await installFixture(page, command => {
    if (command.action === 'read_inventory') return inventory
    if (command.action === 'submit_count') {
      submissions.push(command.payload)
      return { id: 'unexpected' }
    }
    return undefined
  })
  await login(page)
  await page.getByRole('link', { name: 'Kiểm kê', exact: true }).click()
  await page.getByLabel('Whole Milk số lượng').fill('1')
  const search = page.getByRole('searchbox', { name: 'Tìm món' })
  await search.fill('Classic Milk Tea')
  await search.press('Enter')
  const classic = page.getByLabel('Classic Milk Tea số lượng')
  await classic.fill('1,')
  await search.fill('')
  await expect(classic).toHaveCount(0)
  await expect(page.getByRole('progressbar', { name: 'Tiến độ kiểm kê' })).toHaveAttribute('value', '1')
  await page.getByRole('button', { name: 'Gửi kiểm kê' }).click()
  await expect(classic).toBeFocused()
  await expect(classic).toHaveAttribute('aria-invalid', 'true')
  expect(submissions).toEqual([])
})

test('count progress and entered quantities survive switching categories and languages', async ({ page }) => {
  await installFixture(page, command => command.action === 'read_inventory' ? inventory : undefined)
  await login(page)
  await page.getByRole('link', { name: 'Kiểm kê', exact: true }).click()
  await page.getByRole('button', { name: /Trà và cà phê/ }).click()
  await page.getByLabel('Classic Milk Tea số lượng').fill('2')
  await expect(page.getByRole('progressbar', { name: 'Tiến độ kiểm kê' })).toHaveAttribute('value', '1')
  await page.getByRole('button', { name: /Sữa và thực phẩm lạnh/ }).click()
  await expect(page.getByLabel('Classic Milk Tea số lượng')).toHaveCount(0)
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.getByRole('button', { name: /Tea & Coffee/ }).click()
  await expect(page.getByLabel('Classic Milk Tea quantity')).toHaveValue('2')
  await expect(page.getByRole('progressbar', { name: 'Count progress' })).toHaveAttribute('value', '1')
})

test('store links and browser history reuse recent stock while the first count field fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  let reads = 0
  let documents = 0
  page.on('request', request => { if (request.isNavigationRequest()) documents++ })
  await installFixture(page, command => {
    if (command.action !== 'read_inventory') return undefined
    reads++
    return inventory
  })
  await login(page)
  await page.getByRole('button', { name: 'Xem tồn Duluth' }).click()
  await page.getByRole('link', { name: 'Kiểm kê Duluth', exact: true }).click()
  await expect(page.getByLabel('Chi nhánh thao tác')).toHaveValue('duluth')
  const quantity = page.getByLabel('Whole Milk số lượng')
  await expect(quantity).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Chỉ chưa đếm', exact: true })).toBeVisible()
  await expect(page.getByLabel('Lọc theo vị trí', { exact: true })).toBeVisible()
  await quantity.fill('4')
  await expect(page.getByText('Đã lưu bản nháp trên thiết bị')).toBeVisible()
  await expect(page.locator('.submit-dock')).toHaveCSS('position', 'static')
  await quantity.press('Enter')
  await expect(quantity).not.toBeFocused()
  await expect(page.locator('.submit-dock')).toHaveCSS('position', 'sticky')
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Tồn kho', exact: true })).toBeVisible()
  await page.goForward()
  await expect(page.getByLabel('Chi nhánh thao tác')).toHaveValue('duluth')
  await expect(quantity).toHaveValue('4')
  expect(documents).toBe(1)
  expect(reads).toBe(1)

  await page.clock.setFixedTime(new Date(Date.now() + 31_000))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect.poll(() => reads).toBe(2)
  await expect(quantity).toHaveValue('4')
})

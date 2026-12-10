import { expect, test } from '@playwright/test'
import { installFixture, login } from './fixture'

test('a saved jar opens a correctly sized single-label preview', async ({ page }) => {
  await installFixture(page, command => command.action === 'finish_prep' ? { jars: [{
    id: 'jar-fixture', itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', makerName: 'Hà mẫu',
    quantity: { value: '3', unitId: 'L' }, preparedOn: '2026-11-25', useBy: '2026-12-02', jarRef: 'H101', needsReview: false,
  }] } : undefined)
  await login(page)
  await page.getByRole('link', { name: 'Làm mẻ' }).click()
  await page.getByLabel('Ngày làm', { exact: true }).fill('2026-11-25')
  await page.getByLabel('Hũ 1 số lượng').fill('3')
  await page.getByRole('button', { name: 'Lưu mẻ' }).click()
  const dialog = page.getByRole('dialog', { name: 'Xem tem' })
  await expect(dialog).toContainText('Classic Milk Tea')
  await expect(dialog).toContainText('Hà mẫu')
  await expect(dialog).toContainText('3 L')
  await expect(dialog).toContainText('12/02/2026')
  await expect(dialog.getByText('Khổ tem 2.25 × 1.25 inch', { exact: true })).toBeVisible()
  await expect(dialog.locator('[download]')).toHaveCount(0)
  await expect(dialog.locator('img.label-artwork')).toBeVisible()

  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1')
  const media = /\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf)
  expect(media).not.toBeNull()
  expect(Number(media?.[1])).toBeCloseTo(162, 0)
  expect(Number(media?.[2])).toBeCloseTo(90, 0)
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
  await page.evaluate(() => { window.print = () => { document.body.dataset.printRequested = 'true' } })
  await dialog.getByRole('button', { name: 'In tem', exact: true }).click()
  await expect(page.locator('body')).toHaveAttribute('data-print-requested', 'true')
  await page.getByRole('button', { name: 'Đóng', exact: true }).click()
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.getByLabel('Prep date', { exact: true }).fill('2026-11-25')
  await page.getByLabel('Jar 1 quantity').fill('3')
  await page.getByRole('button', { name: 'Save batch' }).click()
  const englishLabel = page.getByRole('dialog', { name: 'View label' })
  await expect(englishLabel).toContainText('Prepared by Hà mẫu')
  await expect(englishLabel).toContainText('Use by')
  await expect(englishLabel).toContainText('12/02/2026')
  await expect(englishLabel.getByRole('button', { name: 'Print label' })).toBeVisible()
})

test('a multi-jar batch offers each saved label in the same print dialog', async ({ page }) => {
  const jar = {
    itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', makerName: 'Hà mẫu',
    preparedOn: '2026-11-25', useBy: '2026-12-02', needsReview: false,
  }
  await installFixture(page, command => command.action === 'finish_prep' ? { jars: [
    { ...jar, id: 'one', jarRef: 'H101', quantity: { value: '3', unitId: 'L' } },
    { ...jar, id: 'two', jarRef: 'H102', quantity: { value: '2', unitId: 'L' } },
  ] } : undefined)
  await login(page)
  await page.getByRole('link', { name: 'Làm mẻ' }).click()
  await page.getByLabel('Hũ 1 số lượng').fill('3')
  await page.getByRole('button', { name: 'Thêm hũ' }).click()
  const added = page.getByLabel('Hũ 2 số lượng')
  await expect(added).toBeFocused()
  await expect(added).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.jar-input[data-new-jar="true"]')).toContainText('Hũ 2')
  await added.fill('2')
  await page.getByRole('button', { name: 'Lưu mẻ' }).click()
  const dialog = page.getByRole('dialog', { name: 'Xem tem' })
  await expect(dialog).toContainText('H101')
  await expect(dialog).toContainText('3 L')
  await expect(dialog.locator('img.label-artwork')).toBeVisible()
  const firstArtwork = await dialog.locator('img.label-artwork').getAttribute('src')
  await dialog.getByRole('button', { name: 'Tem tiếp theo' }).click()
  await expect(dialog).toContainText('H102')
  await expect(dialog).toContainText('2 L')
  await expect(dialog.locator('img.label-artwork')).toBeVisible()
  await expect(dialog.locator('img.label-artwork')).not.toHaveAttribute('src', firstArtwork!)
  await expect(dialog.getByRole('button', { name: 'Tem tiếp theo' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('a delayed assignment list keeps the manager’s current batch entries', async ({ page }) => {
  let release!: () => void
  const assignments = new Promise<void>(resolve => { release = resolve })
  await installFixture(page)
  await page.route('**/__supabase/functions/v1/inventory', async route => {
    if (route.request().postDataJSON().action !== 'read_prep') return route.fallback()
    await assignments
    await route.fulfill({ json: { status: 'committed', value: [{
      id: 'job-late', itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', assignedTo: 'Hà mẫu',
      plannedQuantity: '3', unit: 'L', completedAt: null,
    }] } })
  })
  try {
    await login(page)
    await page.getByRole('link', { name: 'Làm mẻ' }).click()
    await expect(page.getByText('Đang tải việc được giao…')).toBeVisible()
    await page.getByLabel('Ngày làm', { exact: true }).fill('2026-11-25')
    const first = page.getByLabel('Hũ 1 số lượng')
    const second = page.getByLabel('Hũ 2 số lượng')
    await first.fill('2.75')
    await page.getByLabel('Đơn vị hũ 1').selectOption('qt')
    await page.getByRole('button', { name: 'Thêm hũ' }).click()
    await second.fill('1.5')
    release()
    await expect(page.getByRole('heading', { name: 'Việc cần làm' })).toBeVisible()
    await expect(page.getByLabel('Việc đã giao')).toHaveValue('')
    await expect(first).toHaveValue('2.75')
    await expect(second).toHaveValue('1.5')
    await expect(page.getByLabel('Đơn vị hũ 1')).toHaveValue('qt')
    await expect(page.getByLabel('Ngày làm', { exact: true })).toHaveValue('2026-11-25')
  } finally { release() }
})

test('the prep date and storage fields stack without overlapping on small phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 })
  await installFixture(page)
  await login(page)
  await page.getByRole('link', { name: 'Làm mẻ' }).click()
  const date = page.getByLabel('Ngày làm', { exact: true })
  const dateBox = page.locator('.batch-details .date-control')
  const panel = page.locator('.batch-form')
  const storage = page.getByRole('combobox', { name: 'Để tại', exact: true })
  await expect(date).toBeVisible()
  await expect(storage).toBeVisible()
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 650 })
    const day = (await date.boundingBox())!
    const visibleDay = (await dateBox.boundingBox())!
    const form = (await panel.boundingBox())!
    const place = (await storage.boundingBox())!
    expect(day.y + day.height).toBeLessThan(place.y)
    expect(day.x + day.width).toBeLessThanOrEqual(form.x + form.width)
    expect(visibleDay.x).toBeCloseTo(place.x, 0)
    expect(visibleDay.width).toBeCloseTo(place.width, 0)
    expect(visibleDay.x + visibleDay.width).toBeLessThan(form.x + form.width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(day.width).toBeGreaterThan(220)
  }
})

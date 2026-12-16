import { expect, test } from '@playwright/test'
import type { Inventory, Item, Quantity } from '../../supabase/functions/_shared/contracts'
import { fixtureInventory, installFixture, login } from './fixture'

const oldMango: Item = { id: 'frozen-mango', name: 'Mango', category: 'Frozen', unit: 'each', units: ['each'], prep: false }
const packs = [['Mango', 'mango', 'bag'], ['Mango', 'mango', 'case'], ['Kumquat', 'kumquat', 'bottle'],
  ['Passion Fruit', 'passion-fruit', 'bottle'], ['Durian', 'durian', 'box']].map(([name, key, unit]) => ({
  ...oldMango, id: 'frozen-' + key + '-' + unit, productId: 'frozen-' + key, name, unit, units: [unit],
}))

test('counts frozen bags and cases separately without converting a legacy draft', async ({ page }) => {
  let inventory: Inventory = { ...fixtureInventory, items: [oldMango], areas: [
    { id: 'norcross-main', storeId: 'norcross', name: 'Khu chung' },
  ] }
  await installFixture(page, command => {
    if (command.action === 'read_inventory') return inventory
    if (command.action !== 'submit_count') return
    const lines = command.payload.lines as { itemId: string; areaId: string; quantity?: Quantity }[]
    const counted = lines.flatMap(line => line.quantity ? [{ ...line, quantity: line.quantity }] : [])
    expect(counted).toMatchObject([
      { itemId: 'frozen-mango-bag', areaId: 'norcross-front', quantity: { value: '2', unitId: 'bag' } },
      { itemId: 'frozen-mango-bag', areaId: 'norcross-back', quantity: { value: '3', unitId: 'bag' } },
      { itemId: 'frozen-mango-case', areaId: 'norcross-back', quantity: { value: '1', unitId: 'case' } },
    ])
    expect(lines.map(line => line.itemId)).not.toContain('frozen-mango')
    inventory = { ...inventory, stock: counted.map(line => ({ id: line.itemId + ':' + line.areaId, itemId: line.itemId,
      areaId: line.areaId, storeId: 'norcross', quantity: line.quantity.value, usable: line.quantity.value,
      revision: 1, reserved: '0', jarId: null, label: null, countedAt: null,
    })) }
    return { id: 'packaged-count' }
  })
  await login(page)
  await page.goto('/?view=count&store=norcross&item=Mango')
  await page.getByLabel('Mango số lượng').fill('7')
  await expect(page.getByText('Đã lưu bản nháp trên thiết bị')).toBeVisible()

  inventory = { ...fixtureInventory, items: packs }
  await page.reload()
  await page.getByText('Các dòng nháp cần nhập lại').click()
  await expect(page.getByText('Mango · 7 đv')).toBeVisible()
  const mango = page.locator('.count-item').filter({ has: page.getByRole('heading', { name: 'Mango', exact: true }) })
  await expect(mango).toHaveCount(1)
  const packaging = mango.getByRole('combobox', { name: 'Đơn vị Mango', exact: true })
  await expect(mango.locator('.count-inputs').getByRole('combobox', { name: 'Đơn vị Mango', exact: true })).toBeVisible()
  await expect(mango.locator('.count-item-heading').getByRole('combobox')).toHaveCount(0)
  await expect(packaging.locator('option')).toHaveText(['bịch', 'thùng'])
  await expect(packaging).toHaveValue('frozen-mango-bag')
  const bag = mango.getByLabel('Mango · bịch số lượng')
  await expect(bag).toHaveValue('')
  const location = mango.getByRole('combobox', { name: 'Vị trí', exact: true })
  await expect(location.locator('option')).toHaveText(['Tủ trước', 'Tủ sau'])

  // Clicking add while the first unpinned row is blank keeps both rows visible together.
  await mango.getByRole('button', { name: 'Thêm đơn vị / vị trí', exact: true }).click()
  const cartonFront = mango.getByLabel('Mango · thùng · Tủ trước số lượng')
  await expect(cartonFront).toBeFocused()
  await expect(mango.locator('.count-line')).toHaveCount(2)
  await mango.getByLabel('Mango · bịch · Tủ trước số lượng').fill('2')
  const secondRow = mango.locator('.count-line').nth(1)
  await expect(secondRow.getByRole('combobox', { name: 'Vị trí', exact: true }).locator('option')).toHaveText(['Tủ trước', 'Tủ sau'])
  await secondRow.getByRole('combobox', { name: 'Đơn vị Mango', exact: true }).selectOption('frozen-mango-bag')
  const coolerBag = mango.getByLabel('Mango · bịch · Tủ sau số lượng')
  await expect(secondRow.getByRole('combobox', { name: 'Vị trí', exact: true })).toHaveValue('norcross-back')
  await coolerBag.fill('3')
  await expect(mango.getByLabel('Mango · bịch · Tủ trước số lượng')).toHaveValue('2')

  await mango.getByRole('button', { name: 'Thêm đơn vị / vị trí', exact: true }).click()
  await expect(mango.locator('.count-line')).toHaveCount(3)
  const thirdRow = mango.locator('.count-line').nth(2)
  await expect(mango.getByLabel('Mango · thùng · Tủ sau số lượng')).toBeFocused()
  await thirdRow.getByRole('combobox', { name: 'Vị trí', exact: true }).selectOption('norcross-front')
  await expect(mango.locator('.count-line')).toHaveCount(3)
  await expect(thirdRow.getByRole('combobox', { name: 'Vị trí', exact: true })).toHaveValue('norcross-front')
  await thirdRow.getByRole('combobox', { name: 'Vị trí', exact: true }).selectOption('norcross-back')
  await expect(mango.locator('.count-line')).toHaveCount(3)
  await mango.getByLabel('Mango · thùng · Tủ sau số lượng').fill('1')
  await expect(mango.locator('.count-line')).toHaveCount(3)

  await expect(mango.getByLabel('Mango · bịch · Tủ trước số lượng')).toHaveValue('2')
  await expect(coolerBag).toHaveValue('3')
  await expect(mango.getByLabel('Mango · thùng · Tủ sau số lượng')).toHaveValue('1')

  await page.getByRole('button', { name: 'English', exact: true }).click()
  const englishPackaging = mango.locator('.count-line').first().getByRole('combobox', { name: 'Mango unit', exact: true })
  await expect(englishPackaging.locator('option')).toHaveText(['bag', 'case'])
  await expect(mango.locator('.count-line').first().getByRole('combobox', { name: 'Location', exact: true }).locator('option')).toHaveText(['Fridge', 'Walk-in Cooler'])
  await page.reload()
  await expect(mango.getByLabel('Mango · bag · Fridge quantity')).toHaveValue('2')
  await expect(mango.getByLabel('Mango · bag · Walk-in Cooler quantity')).toHaveValue('3')
  await expect(mango.getByLabel('Mango · case · Walk-in Cooler quantity')).toHaveValue('1')
  await page.getByRole('searchbox').fill('Kumquat')
  await expect(page.getByLabel('Kumquat · bottle quantity')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Kumquat unit', exact: true })).toHaveCount(0)
  await page.getByRole('searchbox').fill('Passion Fruit')
  await expect(page.getByLabel('Passion Fruit · bottle quantity')).toBeVisible()
  await page.getByRole('searchbox').fill('Durian')
  await expect(page.getByLabel('Durian · box quantity')).toBeVisible()
  await page.getByRole('button', { name: 'Submit count', exact: true }).click()
  await expect(page.getByText('Stock count submitted.', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  const balance = page.locator('.item-row').filter({ has: page.getByText('Mango', { exact: true }) })
  await expect(balance).toHaveCount(1)
  await expect(balance.getByText('5 bags', { exact: true })).toBeVisible()
  await expect(balance.getByText('1 case', { exact: true })).toBeVisible()
})

test('a restored case count stays editable and submitting it leaves bags uncounted', async ({ page }) => {
  const bagStock = { id: 'bag-stock', itemId: 'frozen-mango-bag', areaId: 'norcross-front',
    storeId: 'norcross', quantity: '5', usable: '5', revision: 2, reserved: '0', jarId: null,
    label: null, countedAt: null }
  let observed: unknown
  await installFixture(page, command => {
    if (command.action === 'read_inventory') return { ...fixtureInventory, items: packs.slice(0, 2), stock: [bagStock] }
    if (command.action === 'submit_count') {
      observed = command.payload.lines
      return { id: 'cases-only' }
    }
    return undefined
  })
  await login(page)
  await page.goto('/?view=count&store=norcross')
  const mango = page.locator('.count-item').filter({ has: page.getByRole('heading', { name: 'Mango', exact: true }) })
  await expect(mango.locator('.count-line')).toHaveCount(1)
  await mango.getByRole('button', { name: 'Thêm đơn vị / vị trí', exact: true }).click()
  const addedRow = mango.locator('.count-line').nth(1)
  const packaging = addedRow.getByRole('combobox', { name: 'Đơn vị Mango', exact: true })
  const addedLocation = addedRow.getByRole('combobox', { name: 'Vị trí', exact: true })
  await expect(packaging).toHaveValue('frozen-mango-case')
  await expect(addedLocation.locator('option')).toHaveText(['Tủ trước', 'Tủ sau'])
  const carton = mango.getByLabel('Mango · thùng · Tủ trước số lượng')
  await carton.fill('3')
  await expect(page.getByText('Đã lưu bản nháp trên thiết bị')).toBeVisible()
  await page.reload()
  await expect(mango.getByLabel('Mango · bịch · Tủ trước số lượng')).toHaveValue('')
  await expect(carton).toHaveValue('3')
  await carton.clear()
  await expect(carton).toBeFocused()
  await carton.fill('4,')
  const submit = page.getByRole('button', { name: 'Gửi kiểm kê', exact: true })
  await submit.click()
  await expect(carton).toBeFocused()
  await expect(carton).toHaveAttribute('aria-invalid', 'true')
  await carton.fill('4')
  await submit.click()
  await expect(page.getByText('Đã gửi phiếu kiểm kê.', { exact: true })).toBeVisible()
  expect(observed).toMatchObject([
    { itemId: 'frozen-mango-bag', state: 'uncounted', stockId: 'bag-stock', basisRevision: 2 },
    { itemId: 'frozen-mango-case', state: 'counted', quantity: { value: '4', unitId: 'case' } },
  ])
})

test('hides zero-quantity packages on subsequent counts and reminds staff to zero positive book stock', async ({ page }) => {
  const stock = [
    { id: 'bag-zero', itemId: 'frozen-mango-bag', areaId: 'norcross-front', storeId: 'norcross',
      quantity: '0', usable: '0', reserved: '0', revision: 3, jarId: null, label: null, countedAt: null },
    { id: 'case-stock', itemId: 'frozen-mango-case', areaId: 'norcross-back', storeId: 'norcross',
      quantity: '2', usable: '2', reserved: '0', revision: 1, jarId: null, label: null, countedAt: null },
  ]
  let observed: unknown
  await installFixture(page, command => {
    if (command.action === 'read_inventory') return { ...fixtureInventory, items: packs.slice(0, 2), stock }
    if (command.action === 'submit_count') {
      observed = command.payload.lines
      return { id: 'zero-hint-check' }
    }
    return undefined
  })
  await login(page)
  await page.goto('/?view=count&store=norcross')
  const mango = page.locator('.count-item').filter({ has: page.getByRole('heading', { name: 'Mango', exact: true }) })
  await expect(mango.locator('.count-line')).toHaveCount(1)
  await expect(mango.getByLabel('Mango · thùng số lượng')).toBeVisible()
  await expect(mango.getByText('Sổ: 2 thùng · nhập 0 nếu hết')).toBeVisible()

  await mango.getByRole('button', { name: 'Đánh dấu hết (0) cho Mango · thùng' }).click()
  await expect(mango.getByLabel('Mango · thùng số lượng')).toHaveValue('0')
  await expect(mango.getByRole('button', { name: /Đánh dấu hết \(0\)/ })).toHaveCount(0)

  await mango.getByRole('button', { name: 'Thêm đơn vị / vị trí', exact: true }).click()
  const added = mango.locator('.count-line').nth(1)
  await added.getByRole('combobox', { name: 'Đơn vị Mango', exact: true }).selectOption('frozen-mango-bag')
  await added.getByRole('combobox', { name: 'Vị trí', exact: true }).selectOption('norcross-front')
  await mango.getByLabel('Mango · bịch · Tủ trước số lượng').fill('3')

  await page.getByRole('button', { name: 'Gửi kiểm kê', exact: true }).click()
  await expect(page.getByText('Đã gửi phiếu kiểm kê.', { exact: true })).toBeVisible()
  expect(observed).toMatchObject([
    { itemId: 'frozen-mango-case', areaId: 'norcross-back', stockId: 'case-stock', basisRevision: 1, state: 'counted', quantity: { value: '0', unitId: 'case' } },
    { itemId: 'frozen-mango-bag', areaId: 'norcross-front', stockId: 'bag-zero', basisRevision: 3, state: 'counted', quantity: { value: '3', unitId: 'bag' } },
  ])
})

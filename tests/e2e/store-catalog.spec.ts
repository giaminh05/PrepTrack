import { expect, test } from '@playwright/test'
import type { Inventory, Item, Quantity } from '../../supabase/functions/_shared/contracts'
import { fixtureInventory, installFixture, login } from './fixture'

test('counts frozen bags and cases separately without converting a legacy draft', async ({ page }) => {
  const oldMango: Item = { id: 'frozen-mango', name: 'Mango', category: 'Frozen', unit: 'each', units: ['each'], prep: false }
  const packs = [['Mango', 'mango', 'bag'], ['Mango', 'mango', 'case'], ['Kumquat', 'kumquat', 'bottle'],
    ['Passion Fruit', 'passion-fruit', 'bottle'], ['Durian', 'durian', 'box']].map(([name, key, unit]) => ({
    ...oldMango, id: `frozen-${key}-${unit}`, productId: `frozen-${key}`, name, unit, units: [unit],
  }))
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
  const bag = mango.getByLabel('Mango · bịch số lượng')
  const carton = mango.getByLabel('Mango · thùng số lượng')
  await expect(bag).toHaveValue('')
  await expect(carton).toHaveValue('')
  const location = mango.getByRole('combobox', { name: 'Vị trí', exact: true })
  await expect(location.first().locator('option')).toHaveText(['Tủ trước', 'Tủ sau'])
  await bag.fill('2')
  await carton.fill('1')
  await location.last().selectOption('norcross-back')
  await mango.getByRole('button', { name: 'Thêm Tủ sau', exact: true }).click()
  const coolerBag = mango.getByLabel('Mango · bịch · Tủ sau số lượng')
  await expect(coolerBag).toBeFocused()
  await coolerBag.fill('3')
  await expect(mango.getByLabel('Mango · bịch · Tủ trước số lượng')).toHaveValue('2')

  await page.getByRole('button', { name: 'English', exact: true }).click()
  await expect(mango.getByRole('combobox', { name: 'Location', exact: true }).locator('option')).toHaveText(['Fridge', 'Walk-in Cooler'])
  await page.getByRole('searchbox').fill('Kumquat')
  await expect(page.getByLabel('Kumquat · bottle quantity')).toBeVisible()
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

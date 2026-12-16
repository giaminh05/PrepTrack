import { expect, test } from '@playwright/test'
import type { Inventory } from '../../supabase/functions/_shared/contracts'
import { duluthPhone, fixtureInventory, installFixture, login } from './fixture'

function makeCatalog(): Inventory {
  return {
    ...fixtureInventory,
    items: [
      { id: 'fresh-oranges', productId: 'fresh-oranges', name: 'Oranges', category: 'Fresh Fruits', unit: 'each', units: ['each'], prep: false },
      { id: 'fresh-oranges-bag', productId: 'fresh-oranges', name: 'Oranges', category: 'Fresh Fruits', unit: 'bag', units: ['bag'], prep: false },
      { id: 'grass-jelly', productId: 'grass-jelly', name: 'Grass Jelly', category: 'Jelly & Toppings', unit: 'tray', units: ['tray'], prep: true },
      { id: 'grass-jelly-container', productId: 'grass-jelly', name: 'Grass Jelly', category: 'Jelly & Toppings', unit: 'container', units: ['container'], prep: true },
      ...fixtureInventory.items,
    ],
    stock: [
      {
        id: 'stk-jar-101', itemId: 'classic-milk-tea', storeId: 'norcross', areaId: 'norcross-front',
        jarId: 'jar-101', quantity: '4', usable: '4', reserved: '0', revision: 2, countedAt: '2026-12-15T10:00:00Z',
        label: { id: 'jar-101', itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea', makerName: 'Lan',
          quantity: { value: '4', unitId: 'L' }, preparedOn: '2026-12-14', useBy: '2026-12-21', jarRef: '#101', needsReview: false },
      },
    ],
  }
}

test('store phones do not see manager item creation or edit controls on inventory', async ({ page }) => {
  await installFixture(page, command => command.action === 'read_inventory' ? makeCatalog() : undefined, duluthPhone)
  await login(page)
  await expect(page.getByRole('button', { name: 'Thêm món', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Sửa/ })).toHaveCount(0)
})

test('manager adds, edits on-hand, edits units, and retires an item directly from inventory popups', async ({ page }) => {
  const inventory = makeCatalog()
  await installFixture(page, command => {
    if (command.action === 'read_inventory') return inventory
    if (command.action === 'create_item') {
      const id = 'custom-' + inventory.items.length
      inventory.items.push({
        id, name: String(command.payload.name), category: String(command.payload.category),
        unit: String(command.payload.unit),
        units: command.payload.unit === 'L' ? ['L', 'qt', 'mL'] : [String(command.payload.unit)],
        prep: Boolean(command.payload.prep),
      })
      return { productId: id }
    }
    if (command.action === 'adjust_stock') {
      const qty = (command.payload.quantity as { value: string }).value
      const stockId = command.payload.stockId as string | undefined
      if (stockId) {
        const row = inventory.stock.find(entry => entry.id === stockId)
        if (row) { row.quantity = qty; row.usable = qty; row.revision += 1 }
        return { stockId, quantity: qty }
      }
      const next = {
        id: 'stk-' + (inventory.stock.length + 1),
        itemId: String(command.payload.itemId),
        storeId: String(command.payload.storeId),
        areaId: String(command.payload.areaId),
        jarId: null, quantity: qty, usable: qty, reserved: '0', revision: 1,
        countedAt: '2026-12-16T03:00:00Z', label: null,
      }
      inventory.stock.push(next)
      return { stockId: next.id, quantity: qty }
    }
    if (command.action === 'manage_item_units') {
      const productId = String(command.payload.productId)
      const op = String(command.payload.op)
      if (op === 'add_unit') {
        const nextUnit = String(command.payload.unit)
        const base = inventory.items.find(item => (item.productId ?? item.id) === productId)!
        inventory.items.push({ ...base, id: productId + '-' + nextUnit, productId, unit: nextUnit, units: [nextUnit] })
        return { productId }
      }
      if (op === 'remove_unit') {
        const removeId = String(command.payload.itemId)
        inventory.items = inventory.items.filter(item => item.id !== removeId)
        return { productId }
      }
    }
    if (command.action === 'retire_item') {
      const productId = String(command.payload.productId)
      inventory.items = inventory.items.filter(item => (item.productId ?? item.id) !== productId)
      return { productId }
    }
    if (command.action === 'read_alerts') return { rules: [], alerts: [], issues: [] }
    if (command.action === 'set_threshold') return { itemId: String(command.payload.itemId), scope: String(command.payload.scope) }
    return undefined
  })

  await login(page)

  // Add item directly on Inventory
  await page.getByRole('button', { name: 'Thêm món', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Thêm món mới' })).toBeVisible()
  await dialog.getByLabel('Tên món').fill('Winter Melon')
  await dialog.getByLabel('Nhóm món').selectOption('Tea & Coffee')
  await dialog.getByRole('button', { name: 'Lưu món mới', exact: true }).click()
  await expect(page.getByText('Đã thêm món mới.')).toBeVisible()
  await expect(page.locator('.item-row').filter({ has: page.getByText('Winter Melon', { exact: true }) })).toHaveCount(1)

  // Open Edit menu on Oranges -> Edit on hand popup
  await page.getByRole('button', { name: 'Sửa Oranges', exact: true }).click()
  const menu = page.getByRole('menu', { name: 'Tùy chọn sửa Oranges' })
  await expect(menu.getByRole('menuitem', { name: 'Edit on hand (Sửa tồn kho)' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'Edit đơn vị (Sửa đơn vị)' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'Đặt ngưỡng sắp hết' })).toBeVisible()
  await menu.getByRole('menuitem', { name: 'Edit on hand (Sửa tồn kho)' }).click()

  const onHand = page.getByRole('dialog')
  await expect(onHand.getByRole('heading', { name: 'Edit on hand · Oranges' })).toBeVisible()
  await onHand.getByLabel('Đơn vị').selectOption('fresh-oranges-bag')
  await onHand.getByLabel('Vị trí').selectOption('norcross-back')
  await onHand.getByLabel(/Số lượng mới/).fill('6')
  await onHand.getByLabel('Lý do (tùy chọn)').fill('Nhập bổ sung')
  await onHand.getByRole('button', { name: 'Lưu tồn kho', exact: true }).click()
  await expect(page.getByText('Đã cập nhật tồn kho.')).toBeVisible()
  const orangesRow = page.locator('.item-row').filter({ has: page.getByText('Oranges', { exact: true }) })
  await expect(orangesRow.getByText('6 bịch')).toBeVisible()

  // Set threshold from Oranges edit menu (multi-unit variant selection)
  await page.getByRole('button', { name: 'Sửa Oranges', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Đặt ngưỡng sắp hết', exact: true }).click()
  const thresholdDialog = page.getByRole('dialog', { name: 'Ngưỡng sắp hết · Oranges' })
  await thresholdDialog.getByLabel('Đơn vị').selectOption('fresh-oranges-bag')
  await thresholdDialog.getByLabel('Phạm vi').selectOption('norcross')
  await thresholdDialog.getByLabel('Ngưỡng sắp hết').fill('8')
  await thresholdDialog.getByRole('button', { name: 'Lưu ngưỡng', exact: true }).click()
  await expect(page.getByText('Đã lưu ngưỡng.')).toBeVisible()

  // Edit units popup: stock > 0 locks removing 'bịch', manager can add & remove 'thùng'
  await page.getByRole('button', { name: 'Sửa Oranges', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Edit đơn vị (Sửa đơn vị)' }).click()
  const unitsDialog = page.getByRole('dialog')
  await expect(unitsDialog.getByRole('button', { name: 'Xóa đơn vị bịch' })).toBeDisabled()
  await unitsDialog.getByLabel('Thêm đơn vị').selectOption('case')
  await unitsDialog.getByRole('button', { name: 'Thêm đơn vị', exact: true }).click()
  await expect(unitsDialog.getByText('Đã cập nhật đơn vị.')).toBeVisible()
  await expect(unitsDialog.getByRole('button', { name: 'Xóa đơn vị thùng' })).toBeEnabled()
  await unitsDialog.getByRole('button', { name: 'Xóa đơn vị thùng' }).click()
  await expect(unitsDialog.getByRole('button', { name: 'Xóa đơn vị thùng' })).toHaveCount(0)
  await unitsDialog.getByRole('button', { name: 'Đóng', exact: true }).last().click()

  // Edit on hand on a prep item jar
  await page.getByRole('button', { name: 'Sửa Classic Milk Tea', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Edit on hand (Sửa tồn kho)' }).click()
  const prepDialog = page.getByRole('dialog')
  await prepDialog.getByLabel(/Số lượng mới/).fill('2.5')
  await prepDialog.getByRole('button', { name: 'Lưu tồn kho', exact: true }).click()
  await expect(page.locator('.item-row').filter({ has: page.getByText('Classic Milk Tea', { exact: true }) }).getByText('2.5 L')).toBeVisible()

  // Remove item is blocked while Oranges has stock, then succeeds after zeroing stock
  await page.getByRole('button', { name: 'Sửa Oranges', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Xóa món' }).click()
  await expect(page.getByRole('button', { name: 'Xác nhận xóa món', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()

  await page.getByRole('button', { name: 'Sửa Oranges', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Edit on hand (Sửa tồn kho)' }).click()
  await page.getByRole('dialog').getByLabel('Đơn vị').selectOption('fresh-oranges-bag')
  await page.getByRole('dialog').getByLabel('Vị trí').selectOption('norcross-back')
  await page.getByRole('dialog').getByLabel(/Số lượng mới/).fill('0')
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu tồn kho', exact: true }).click()

  await page.getByRole('button', { name: 'Sửa Oranges', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Xóa món' }).click()
  await page.getByRole('button', { name: 'Xác nhận xóa món', exact: true }).click()
  await expect(page.locator('.item-row').filter({ has: page.getByText('Oranges', { exact: true }) })).toHaveCount(0)

  // Prep form distinguishes tray and container variants of Grass Jelly
  await page.getByRole('link', { name: 'Làm mẻ', exact: true }).click()
  const itemSelect = page.getByRole('combobox', { name: 'Món', exact: true })
  await expect(itemSelect).toBeVisible()
  await expect(itemSelect.locator('option')).toHaveText([
    'Grass Jelly · khay',
    'Grass Jelly · hũ',
    'Classic Milk Tea',
    'Winter Melon',
  ])
})

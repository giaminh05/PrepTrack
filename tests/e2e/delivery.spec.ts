import { expect, test } from '@playwright/test'
import type { StockRow } from '../../supabase/functions/_shared/contracts'
import { duluthPhone, fixtureInventory, installFixture, login, person } from './fixture'

test('courier records the actual quantity on the assigned trip', async ({ page }) => {
  let delivered = false
  let submitted: unknown
  await installFixture(page, command => {
    if (command.action === 'read_trips') return [{
      id: 'trip-fixture', state: delivered ? 'delivered' : 'open', courierId: person.id, courierName: person.name,
      createdAt: '2026-12-08T12:00:00Z', deliveredAt: null, resolution: null,
      lines: [{ id: 'line-fixture', stockId: 'stock-fixture', itemName: 'Classic Milk Tea', unit: 'L',
        plannedQuantity: '3', actualQuantity: delivered ? '2' : null, sourceQuantity: '5', label: null,
        destinationLabel: null, destinationArea: 'Tủ sau' }],
    }]
    if (command.action === 'record_delivery') { delivered = true; submitted = command.payload; return { id: 'trip-fixture', state: 'delivered' } }
    return undefined
  })
  await login(page)
  await page.getByRole('link', { name: 'Giao hàng' }).click()
  await page.getByLabel('Classic Milk Tea thực giao').fill('2')
  await page.getByRole('button', { name: 'Đã giao', exact: true }).click()
  await expect(page.getByText('Thực giao 2 L')).toBeVisible()
  expect(submitted).toMatchObject({ tripId: 'trip-fixture', actualLines: [{ lineId: 'line-fixture', quantity: { value: '2', unitId: 'L' } }] })
})

test('the store phone identifies identical jars by their printed references', async ({ page }) => {
  let submitted: unknown
  await installFixture(page, command => {
    if (command.action === 'read_trips') return [{
      id: 'two-jars', state: submitted ? 'delivered' : 'open', courierId: 'employee', courierName: 'Quỳnh Anh',
      createdAt: '2026-12-08T12:00:00Z', deliveredAt: null, resolution: null,
      lines: ['H2', 'H1'].map((sourceJarRef, index) => ({
        id: sourceJarRef, stockId: 'stock-' + sourceJarRef, itemName: 'Classic Milk Tea', unit: 'L', sourceJarRef,
        plannedQuantity: '3', actualQuantity: submitted ? (index === 0 ? '0' : '3') : null,
        sourceQuantity: null, sourceRevision: null, label: { id: 'jar-' + sourceJarRef, useBy: '2026-12-15' },
        destinationLabel: null, destinationArea: 'Tủ sau',
      })),
    }]
    if (command.action === 'record_delivery') { submitted = command.payload; return { id: 'two-jars', state: 'delivered' } }
    return undefined
  }, duluthPhone)
  await login(page)
  await page.getByRole('link', { name: 'Giao hàng', exact: true }).tap()
  const trip = page.locator('.trip-card')
  await expect(trip.locator('.item-row strong')).toHaveText(['Classic Milk Tea · H2', 'Classic Milk Tea · H1'])
  await trip.getByLabel('Classic Milk Tea · H2 thực giao', { exact: true }).fill('0')
  await expect(trip.getByLabel('Classic Milk Tea · H1 thực giao', { exact: true })).toHaveValue('3')
  await trip.getByRole('button', { name: 'Đã giao', exact: true }).tap()
  const pin = page.getByRole('dialog', { name: 'Nhập PIN nhân viên' })
  await pin.getByLabel('PIN 4 số').fill('0426')
  await pin.getByRole('button', { name: 'Đã giao', exact: true }).tap()
  const posted = trip.locator('.item-row').filter({ hasText: 'Classic Milk Tea · H1' })
  await expect(posted).toContainText('Thực giao 3 L')
  expect(submitted).toMatchObject({ tripId: 'two-jars', actualLines: [
    { lineId: 'H2', quantity: { value: '0', unitId: 'L' } },
    { lineId: 'H1', quantity: { value: '3', unitId: 'L' } },
  ] })
})

test('the delivery picker starts with the printed jar reference on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const stock: StockRow[] = ['H1', 'H2'].map(jarRef => ({
    id: 'stock-' + jarRef, storeId: 'norcross', areaId: 'norcross-back', itemId: 'classic-milk-tea',
    jarId: 'jar-' + jarRef, quantity: '3', usable: '3', reserved: '0', revision: 1, countedAt: null,
    label: {
      id: 'jar-' + jarRef, jarRef, itemId: 'classic-milk-tea', itemName: 'Classic Milk Tea',
      makerName: 'Quỳnh Anh', quantity: { value: '3', unitId: 'L' },
      preparedOn: '2026-12-08', useBy: '2026-12-15', needsReview: false,
    },
  }))
  let submitted: unknown
  await installFixture(page, command => {
    if (command.action === 'read_inventory') return { ...fixtureInventory, stock }
    if (command.action === 'create_trip') {
      submitted = command.payload
      return { id: 'created-trip' }
    }
    return undefined
  })
  await login(page)
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.getByRole('link', { name: 'Deliveries' }).click()
  await page.getByText('Create a Norcross → Duluth delivery', { exact: true }).click()
  const picker = page.getByRole('combobox', { name: 'Stock at Norcross' })
  await expect(picker.locator('option')).toHaveText([/^H1 · Classic Milk Tea/, /^H2 · Classic Milk Tea/])
  await picker.selectOption('stock-H2')
  await page.getByLabel('Planned delivery amount (L)', { exact: true }).fill('3')
  await page.getByRole('button', { name: 'Save delivery' }).click()
  await expect(page.getByText('Delivery created.')).toBeVisible()
  expect(submitted).toMatchObject({ lines: [{ stockId: 'stock-H2', quantity: { value: '3', unitId: 'L' } }] })
})

import { expect, test } from '@playwright/test'
import { installFixture, login, person } from './fixture'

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

import { expect, test } from 'vitest'
import type { Inventory, Store } from '../../../supabase/functions/_shared/contracts'
import { findZeroStockBin, initialLines, newLine } from './countContract'

const store: Store = { id: 'norcross', name: 'Norcross', timezone: 'America/New_York', today: '2026-12-16' }

test('initialLines omits zero-quantity non-prep bins while findZeroStockBin matches them on re-entry', () => {
  const inventory: Inventory = {
    stores: [store],
    areas: [
      { id: 'norcross-front', storeId: 'norcross', name: 'Tủ trước' },
      { id: 'norcross-back', storeId: 'norcross', name: 'Tủ sau' },
    ],
    items: [
      { id: 'frozen-mango-bag', productId: 'frozen-mango', name: 'Mango', category: 'Frozen', unit: 'bag', units: ['bag'], prep: false },
      { id: 'frozen-mango-case', productId: 'frozen-mango', name: 'Mango', category: 'Frozen', unit: 'case', units: ['case'], prep: false },
    ],
    stock: [
      { id: 'stk-bag-zero', itemId: 'frozen-mango-bag', storeId: 'norcross', areaId: 'norcross-front', jarId: null,
        quantity: '0', usable: '0', reserved: '0', revision: 4, countedAt: '2026-12-15T10:00:00Z', label: null },
      { id: 'stk-case-pos', itemId: 'frozen-mango-case', storeId: 'norcross', areaId: 'norcross-back', jarId: null,
        quantity: '2', usable: '2', reserved: '0', revision: 1, countedAt: '2026-12-15T10:00:00Z', label: null },
    ],
  }

  const lines = initialLines(inventory, store)
  const bagLine = lines.find(line => line.itemId === 'frozen-mango-bag')!
  const caseLine = lines.find(line => line.itemId === 'frozen-mango-case')!
  expect(bagLine.stockId).toBeUndefined()
  expect(caseLine.stockId).toBe('stk-case-pos')

  const enteredBag = { ...newLine('frozen-mango-bag', 'norcross-front', 'bag'), quantity: '3' }
  expect(findZeroStockBin(inventory, store.id, enteredBag)).toMatchObject({ id: 'stk-bag-zero', revision: 4 })
})

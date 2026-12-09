import type { Inventory, Store } from '../../../supabase/functions/_shared/contracts'

export type DraftLine = {
  key: string; itemId: string; areaId: string; stockId?: string; jarId?: string; basisRevision: number
  jarRef?: string; quantity: string; unitId: string; preparedOn: string; useBy: string
  needsReview: boolean; observedAt: string
}

export const countQuantityPattern = '[0-9]{1,12}([.,][0-9]{1,9})?'
const countQuantity = new RegExp('^' + countQuantityPattern + '$')

export function validCountQuantity(value: string) {
  return countQuantity.test(value.trim())
}

export function newLine(itemId: string, areaId: string, unitId: string): DraftLine {
  return { key: crypto.randomUUID(), itemId, areaId, unitId, basisRevision: 0,
    quantity: '', preparedOn: '', useBy: '', needsReview: false, observedAt: new Date().toISOString() }
}

export function initialLines(inventory: Inventory, store: Store): DraftLine[] {
  return inventory.items.flatMap(item => {
    const recorded = inventory.stock.filter(row => row.itemId === item.id && row.storeId === store.id
      && (Number(row.quantity) > 0 || !row.jarId))
    if (!recorded.length) return newLine(item.id, store.id + (item.prep ? '-back' : '-main'), item.unit)
    return recorded.map(row => ({
      ...newLine(item.id, row.areaId, item.unit), stockId: row.id, jarId: row.jarId ?? undefined,
      jarRef: row.label?.jarRef, basisRevision: row.revision, preparedOn: row.label?.preparedOn ?? '',
      useBy: row.label?.useBy ?? '',
    }))
  })
}

export function asObservation(line: DraftLine) {
  const value = line.quantity.trim().replace(',', '.')
  return {
    itemId: line.itemId, areaId: line.areaId, stockId: line.stockId, jarId: line.jarId,
    basisRevision: line.basisRevision, observedAt: line.observedAt,
    state: line.needsReview ? 'needs_review' : value ? 'counted' : 'uncounted',
    quantity: value ? { value, unitId: line.unitId } : undefined,
    preparedOn: line.preparedOn || undefined, useBy: line.useBy || undefined,
  }
}

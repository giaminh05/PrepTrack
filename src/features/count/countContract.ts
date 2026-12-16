import type { Inventory, Store } from '../../../supabase/functions/_shared/contracts'

export type DraftLine = {
  key: string; itemId: string; areaId: string; stockId?: string; jarId?: string; basisRevision: number
  jarRef?: string; quantity: string; unitId: string; preparedOn: string; useBy: string
  observedAt: string
}
export type CountDraft = { id: string; businessDate: string; lines: DraftLine[]; previousLines?: DraftLine[] }

export const countQuantityPattern = '[0-9]{1,12}([.,][0-9]{1,9})?'
const countQuantity = new RegExp('^' + countQuantityPattern + '$')

export function validCountQuantity(value: string) {
  return countQuantity.test(value.trim())
}

export function newLine(itemId: string, areaId: string, unitId: string): DraftLine {
  return { key: crypto.randomUUID(), itemId, areaId, unitId, basisRevision: 0,
    quantity: '', preparedOn: '', useBy: '', observedAt: new Date().toISOString() }
}

export function initialLines(inventory: Inventory, store: Store): DraftLine[] {
  const areas = inventory.areas.filter(area => area.storeId === store.id)
  return inventory.items.flatMap(item => {
    const recorded = inventory.stock.filter(row => row.itemId === item.id && row.storeId === store.id
      && Number(row.quantity) > 0)
    if (!recorded.length) {
      const preferred = store.id + (item.prep ? '-back' : '-front')
      return newLine(item.id, areas.find(area => area.id === preferred)?.id ?? areas[0]?.id ?? preferred, item.unit)
    }
    return recorded.map(row => ({
      ...newLine(item.id, row.areaId, item.unit), stockId: row.id, jarId: row.jarId ?? undefined,
      jarRef: row.label?.jarRef, basisRevision: row.revision, preparedOn: row.label?.preparedOn ?? '',
      useBy: row.label?.useBy ?? '',
    }))
  })
}

export function restoreCountDraft(saved: CountDraft, fresh: CountDraft, inventory: Inventory, store: Store): CountDraft {
  const items = new Map(inventory.items.map(item => [item.id, item]))
  const areas = new Set(inventory.areas.filter(area => area.storeId === store.id).map(area => area.id))
  const current = new Map<string, DraftLine[]>()
  const previous = [...(saved.previousLines ?? [])]
  let updated = false
  for (const line of saved.lines) {
    if (areas.has(line.areaId) && items.get(line.itemId)?.units.includes(line.unitId)) {
      const lines = current.get(line.itemId) ?? []
      lines.push(line)
      current.set(line.itemId, lines)
    } else {
      updated = true
      if (line.quantity.trim()) previous.push(line)
    }
  }
  if (!updated && fresh.lines.every(line => current.has(line.itemId))) return saved
  const lines = [...current.values()].flat()
  const usedKeys = new Set(lines.map(line => line.key))
  for (const line of fresh.lines) {
    if (!current.has(line.itemId)) {
      lines.push(usedKeys.has(line.key) ? { ...line, key: crypto.randomUUID() } : line)
    }
  }
  return { ...saved, id: fresh.id, lines, previousLines: previous }
}

export function findZeroStockBin(inventory: Inventory, storeId: string, line: DraftLine) {
  return inventory.stock.find(row => row.storeId === storeId && row.areaId === line.areaId
    && row.itemId === line.itemId && !row.jarId && Number(row.quantity) <= 0)
}

export function asObservation(line: DraftLine) {
  const value = line.quantity.trim().replace(',', '.')
  return {
    itemId: line.itemId, areaId: line.areaId, stockId: line.stockId, jarId: line.jarId,
    basisRevision: line.basisRevision, observedAt: line.observedAt,
    state: value ? 'counted' : 'uncounted',
    quantity: value ? { value, unitId: line.unitId } : undefined,
    preparedOn: line.preparedOn || undefined, useBy: line.useBy || undefined,
  }
}

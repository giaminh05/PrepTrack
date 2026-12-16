import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Inventory, Item } from '../../../supabase/functions/_shared/contracts'
import Icon from '../../components/Icon'
import Modal from '../../components/Modal'
import { useMutation, useQuery } from '../../data/useWorkflow'
import { useLocale } from '../../locale'
import { appRoute } from '../../navigation'
import { countQuantityPattern } from '../count/countContract'

const categories = [
  'Milk & Dairy', 'Frozen', 'Fresh Fruits', 'Bakery & Desserts',
  'Tea & Coffee', 'Jelly & Toppings', 'Foam', 'Other Prep',
] as const
const prepCategories = new Set<string>(['Tea & Coffee', 'Jelly & Toppings', 'Foam', 'Other Prep'])
const baseUnits = ['each', 'bag', 'case', 'bottle', 'box', 'cup', 'tray', 'container', 'L'] as const
const volumeUnits = ['qt', 'mL'] as const

const normalizeDecimal = (value: string) => value.trim().replace(',', '.')

function variantInUse(inventory: Inventory, itemId: string) {
  return inventory.stock.some(row => row.itemId === itemId && (Number(row.quantity) > 0 || Number(row.reserved) > 0))
}

/** Manager dialog to adjust physical on-hand stock directly from Inventory. */
export function EditOnHandDialog({ item, variants, inventory, initialStoreId, close, saved }: {
  item: Item; variants: Item[]; inventory: Inventory; initialStoreId: string
  close: () => void; saved: () => void
}) {
  const { t, unit, area: areaName, amount, date } = useLocale()
  const { post, busy, error, clearError } = useMutation()
  const [storeId, setStoreId] = useState(initialStoreId || inventory.stores[0]?.id || 'norcross')
  const [variantId, setVariantId] = useState(variants[0]?.id ?? item.id)
  const areas = inventory.areas.filter(area => area.storeId === storeId)
  const [areaId, setAreaId] = useState(areas[0]?.id ?? '')
  const variantIds = new Set(variants.map(entry => entry.id))
  const storeJars = inventory.stock.filter(row =>
    row.storeId === storeId && variantIds.has(row.itemId) && (row.jarId || Number(row.quantity) > 0))
  const [jarStockId, setJarStockId] = useState(storeJars[0]?.id ?? '')
  const activeArea = areas.find(area => area.id === areaId) ?? areas[0]
  const activeVariant = variants.find(entry => entry.id === variantId) ?? variants[0] ?? item
  const existingBin = !item.prep && activeArea
    ? inventory.stock.find(row =>
      row.storeId === storeId && row.areaId === activeArea.id && row.itemId === activeVariant.id && !row.jarId)
    : storeJars.find(row => row.id === jarStockId) ?? storeJars[0]
  const activeRowVariant = existingBin
    ? variants.find(entry => entry.id === existingBin.itemId) ?? activeVariant
    : activeVariant
  const currentValue = existingBin?.quantity ?? '0'
  const reservedValue = existingBin?.reserved ?? '0'
  const [quantityDraft, setQuantityDraft] = useState<{ key: string; value: string }>()
  const selectionKey = [storeId, activeArea?.id ?? '', activeRowVariant.id, existingBin?.id ?? '', currentValue].join(':')
  const quantity = quantityDraft?.key === selectionKey ? quantityDraft.value : currentValue
  const [reason, setReason] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !activeArea) return
    if (item.prep && !existingBin) return
    clearError()
    const payload: Record<string, unknown> = existingBin
      ? {
        storeId, stockId: existingBin.id, basisRevision: existingBin.revision,
        quantity: { value: normalizeDecimal(quantity), unitId: activeRowVariant.unit }, reason: reason.trim(),
      }
      : {
        storeId, itemId: activeVariant.id, areaId: activeArea.id,
        quantity: { value: normalizeDecimal(quantity), unitId: activeVariant.unit }, reason: reason.trim(),
      }
    const result = await post('adjust_stock', payload)
    if (result) saved()
  }

  return <Modal title={t('onHandTitle', { item: item.name })} close={close}>
    <form className="dialog-scroll stack" onSubmit={submit}>
      <label>{t('store')}
        <select value={storeId} disabled={busy} onChange={event => {
          const nextStore = event.target.value
          setStoreId(nextStore)
          const nextAreas = inventory.areas.filter(area => area.storeId === nextStore)
          setAreaId(nextAreas[0]?.id ?? '')
          const nextJars = inventory.stock.filter(row =>
            row.storeId === nextStore && variantIds.has(row.itemId) && (row.jarId || Number(row.quantity) > 0))
          setJarStockId(nextJars[0]?.id ?? '')
        }}>
          {inventory.stores.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
        </select>
      </label>

      {item.prep ? (
        storeJars.length === 0 ? <div className="stack">
          <p className="muted">{t('noPrepJarsAtStore', { store: inventory.stores.find(s => s.id === storeId)?.name ?? storeId })}</p>
          <a className="button secondary" data-app-link href={appRoute('prep', { store: storeId })} onClick={close}>
            {t('openPrep')}
          </a>
        </div> : <>
          <label>{t('jarSelect')}
            <select value={existingBin?.id ?? ''} disabled={busy} onChange={event => setJarStockId(event.target.value)}>
              {storeJars.map(row => {
                const rowUnit = variants.find(v => v.id === row.itemId)?.unit ?? activeVariant.unit
                const areaLabel = areaName(inventory.areas.find(a => a.id === row.areaId)?.name ?? row.areaId)
                const jarTag = row.label?.jarRef ? `${row.label.jarRef} · ${date(row.label.useBy)}` : t('unlabeledJar')
                return <option key={row.id} value={row.id}>
                  {`${jarTag} · ${areaLabel} (${amount(row.quantity, rowUnit)})`}
                </option>
              })}
            </select>
          </label>
        </>
      ) : <>
        <div className="form-grid">
          {variants.length > 1 && <label>{t('unit')}
            <select value={activeVariant.id} disabled={busy} onChange={event => setVariantId(event.target.value)}>
              {variants.map(variant => <option key={variant.id} value={variant.id}>{unit(variant.unit)}</option>)}
            </select>
          </label>}
          <label>{t('location')}
            <select value={activeArea?.id ?? ''} disabled={busy} onChange={event => setAreaId(event.target.value)}>
              {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}
            </select>
          </label>
        </div>
      </>}

      {(!item.prep || storeJars.length > 0) && <>
        <div className="dialog-stat">
          <span>{t('currentOnHand')}: <strong>{amount(currentValue, activeRowVariant.unit)}</strong></span>
          {Number(reservedValue) > 0 && <small className="status status-warn">
            {t('reservedAmount', { amount: amount(reservedValue, activeRowVariant.unit) })}
          </small>}
        </div>
        <label>{t('newOnHand')} ({unit(activeRowVariant.unit)})
          <input name="quantity" inputMode="decimal" pattern={countQuantityPattern} required data-dialog-focus
            value={quantity} disabled={busy} onChange={event => setQuantityDraft({ key: selectionKey, value: event.target.value })} />
        </label>
        <label>{t('optionalReason')}
          <input name="reason" maxLength={300} placeholder={t('reasonPlaceholder')} value={reason} disabled={busy}
            onChange={event => setReason(event.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="button-row">
          <button disabled={busy}>{t('saveOnHand')}</button>
          <button type="button" className="secondary" disabled={busy} onClick={close}>{t('cancel')}</button>
        </div>
      </>}
    </form>
  </Modal>
}

/** Manager dialog to rename an item or add/replace/remove its units or variants. */
export function EditUnitsDialog({ productId, variants, inventory, close, saved }: {
  productId: string; variants: Item[]; inventory: Inventory; close: () => void; saved: (keepOpen?: boolean) => void
}) {
  const { t, unit } = useLocale()
  const { post, busy, error, clearError } = useMutation()
  const [unitSaved, setUnitSaved] = useState(false)
  const primary = variants[0]
  const [nameDraft, setNameDraft] = useState<{ base: string; value: string }>()
  const name = nameDraft?.base === primary.name ? nameDraft.value : primary.name
  const activePackageUnits = new Set(variants.map(v => v.unit))
  const lVariant = variants.find(v => v.unit === 'L')
  const availableUnits: string[] = [
    ...baseUnits.filter(u => !activePackageUnits.has(u)),
    ...(lVariant ? volumeUnits.filter(u => !lVariant.units.includes(u)) : []),
  ]
  const [newUnitChoice, setNewUnitChoice] = useState('')
  const newUnit = availableUnits.includes(newUnitChoice) ? newUnitChoice : (availableUnits[0] ?? '')
  const [replaceTargets, setReplaceTargets] = useState<Record<string, string>>({})

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !name.trim()) return
    clearError()
    const result = await post('manage_item_units', { productId, op: 'rename', name: name.trim() })
    if (result) { setUnitSaved(true); saved(true) }
  }

  async function addUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !newUnit) return
    clearError()
    const result = await post('manage_item_units', { productId, op: 'add_unit', unit: newUnit })
    if (result) { setUnitSaved(true); saved(true) }
  }

  async function removeVariant(itemId: string, unitId?: string) {
    if (busy) return
    clearError()
    const result = await post('manage_item_units', {
      productId, op: 'remove_unit', itemId, ...(unitId ? { unit: unitId } : {}),
    })
    if (result) { setUnitSaved(true); saved(true) }
  }

  async function replaceVariant(itemId: string, nextUnit: string) {
    if (busy || !nextUnit) return
    clearError()
    const result = await post('manage_item_units', { productId, op: 'replace_unit', itemId, unit: nextUnit })
    if (result) { setUnitSaved(true); saved(true) }
  }

  return <Modal title={t('unitsTitle', { item: primary.name })} close={close}>
    <div className="dialog-scroll stack">
      <form className="inline-edit-form" onSubmit={rename}>
        <label>{t('itemName')}
          <input value={name} maxLength={80} required data-dialog-focus disabled={busy}
            onChange={event => setNameDraft({ base: primary.name, value: event.target.value })} />
        </label>
        <button className="secondary" disabled={busy || !name.trim() || name.trim() === primary.name}>{t('saveName')}</button>
      </form>

      <div className="stack">
        <strong className="section-label">{t('currentUnits')}</strong>
        <ul className="unit-edit-list">
          {variants.map(variant => {
            const inUse = variantInUse(inventory, variant.id)
            const canRemove = variants.length > 1 && !inUse
            const replaceChoices = baseUnits.filter(u => !activePackageUnits.has(u))
            const selectedReplace = replaceTargets[variant.id] && replaceChoices.includes(replaceTargets[variant.id] as typeof baseUnits[number])
              ? replaceTargets[variant.id]
              : (replaceChoices[0] ?? '')
            return <li key={variant.id} className="unit-edit-row">
              <div className="unit-edit-info">
                <strong>{unit(variant.unit)}</strong>
                {variant.unit === 'L' && variant.units.filter(u => u !== 'L').length > 0 && <div className="unit-sub-chips">
                  {variant.units.filter(u => u !== 'L').map(sub => (
                    <button key={sub} type="button" className="chip-button" disabled={busy}
                      aria-label={`${t('removeUnit')} ${unit(sub)}`}
                      onClick={() => void removeVariant(variant.id, sub)}>
                      <span>{unit(sub)}</span><Icon name="close" />
                    </button>
                  ))}
                </div>}
                {inUse && <small className="muted">{t('inUseHint')}</small>}
                {!inUse && variants.length <= 1 && <small className="muted">{t('lastUnitHint')}</small>}
              </div>
              <div className="unit-edit-actions">
                {!inUse && replaceChoices.length > 0 && <div className="unit-replace-group">
                  <select aria-label={`${t('replaceUnit')} (${unit(variant.unit)})`} value={selectedReplace} disabled={busy}
                    onChange={event => setReplaceTargets(current => ({ ...current, [variant.id]: event.target.value }))}>
                    {replaceChoices.map(u => <option key={u} value={u}>{unit(u)}</option>)}
                  </select>
                  <button type="button" className="secondary" disabled={busy}
                    onClick={() => void replaceVariant(variant.id, selectedReplace)}>{t('replaceUnit')}</button>
                </div>}
                <button type="button" className="secondary" disabled={busy || !canRemove}
                  aria-label={`${t('removeUnit')} ${unit(variant.unit)}`}
                  onClick={() => void removeVariant(variant.id)}>
                  {t('removeUnit')}
                </button>
              </div>
            </li>
          })}
        </ul>
      </div>

      {availableUnits.length > 0 && <form className="inline-edit-form" onSubmit={addUnit}>
        <label>{t('addUnit')}
          <select value={newUnit} disabled={busy} onChange={event => setNewUnitChoice(event.target.value)}>
            {availableUnits.map(u => <option key={u} value={u}>{unit(u)}</option>)}
          </select>
        </label>
        <button disabled={busy || !newUnit}>{t('addUnit')}</button>
      </form>}

      {unitSaved && <p className="notice" role="status">{t('unitUpdated')}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="button-row">
        <button type="button" className="secondary" disabled={busy} onClick={close}>{t('close')}</button>
      </div>
    </div>
  </Modal>
}

/** Manager dialog to add a new catalog item directly from Inventory. */
export function AddItemDialog({ close, saved }: { close: () => void; saved: () => void }) {
  const { t, unit, category: categoryName } = useLocale()
  const { post, busy, error, clearError } = useMutation()
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>(categories[0])
  const [prep, setPrep] = useState(false)
  const [primaryUnit, setPrimaryUnit] = useState<string>('each')
  const [extraUnit, setExtraUnit] = useState('')

  function handleCategoryChange(nextCategory: string) {
    setCategory(nextCategory)
    const isPrepCat = prepCategories.has(nextCategory)
    setPrep(isPrepCat)
    if (isPrepCat && (primaryUnit === 'each' || primaryUnit === 'bag')) setPrimaryUnit('L')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !name.trim()) return
    clearError()
    const result = await post('create_item', {
      name: name.trim(),
      category,
      unit: primaryUnit,
      prep,
      extraUnits: extraUnit && extraUnit !== primaryUnit ? [extraUnit] : [],
    })
    if (result) saved()
  }

  return <Modal title={t('newItemTitle')} close={close}>
    <form className="dialog-scroll stack" onSubmit={submit}>
      <label>{t('itemName')}
        <input name="name" maxLength={80} required data-dialog-focus value={name} disabled={busy}
          onChange={event => setName(event.target.value)} />
      </label>
      <label>{t('categoryLabel')}
        <select value={category} disabled={busy} onChange={event => handleCategoryChange(event.target.value)}>
          {categories.map(entry => <option key={entry} value={entry}>{categoryName(entry)}</option>)}
        </select>
      </label>
      <label className="checkbox-row">
        <input type="checkbox" checked={prep} disabled={busy} onChange={event => setPrep(event.target.checked)} />
        <span>{t('prepTracked')}</span>
      </label>
      <div className="form-grid">
        <label>{t('primaryUnit')}
          <select value={primaryUnit} disabled={busy} onChange={event => setPrimaryUnit(event.target.value)}>
            {baseUnits.map(entry => <option key={entry} value={entry}>{unit(entry)}</option>)}
          </select>
        </label>
        <label>{t('extraPackageUnit')}
          <select value={extraUnit} disabled={busy} onChange={event => setExtraUnit(event.target.value)}>
            <option value="">{t('noExtraUnit')}</option>
            {baseUnits.filter(entry => entry !== primaryUnit).map(entry => <option key={entry} value={entry}>{unit(entry)}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="button-row">
        <button disabled={busy || !name.trim()}>{t('saveItem')}</button>
        <button type="button" className="secondary" disabled={busy} onClick={close}>{t('cancel')}</button>
      </div>
    </form>
  </Modal>
}

/** Manager dialog to configure low-stock alert thresholds for an item directly from Inventory. */
export function EditThresholdDialog({ item, variants, inventory, initialStoreId, actorId, close, saved }: {
  item: Item; variants: Item[]; inventory: Inventory; initialStoreId: string; actorId: string
  close: () => void; saved: () => void
}) {
  const { t, unit, amount } = useLocale()
  const { post, busy, error, clearError } = useMutation()
  type ThresholdRule = { itemId: string; itemName: string; scope: string; amount: string; unit: string }
  const alertsQuery = useQuery<{ rules: ThresholdRule[] }>('read_alerts', actorId)
  const [variantId, setVariantId] = useState(variants[0]?.id ?? item.id)
  const [scope, setScope] = useState(initialStoreId || 'combined')
  const activeVariant = variants.find(entry => entry.id === variantId) ?? variants[0] ?? item
  const variantIds = new Set(variants.map(entry => entry.id))
  const itemRules = (alertsQuery.value?.rules ?? []).filter(rule => variantIds.has(rule.itemId))
  const existingRule = itemRules.find(rule => rule.itemId === activeVariant.id && rule.scope === scope)
  const selectionKey = [activeVariant.id, scope, existingRule?.amount ?? ''].join(':')
  const [thresholdDraft, setThresholdDraft] = useState<{ key: string; value: string }>()
  const thresholdValue = thresholdDraft?.key === selectionKey ? thresholdDraft.value : (existingRule?.amount ?? '')
  const scopeLabel = (value: string) => value === 'combined'
    ? t('bothStores')
    : (inventory.stores.find(store => store.id === value)?.name ?? value)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    clearError()
    const result = await post('set_threshold', {
      itemId: activeVariant.id,
      scope,
      quantity: { value: normalizeDecimal(thresholdValue), unitId: activeVariant.unit },
    })
    if (result) saved()
  }

  return <Modal title={t('thresholdTitle', { item: item.name })} close={close}>
    <form className="dialog-scroll stack" onSubmit={submit}>
      <div className={variants.length > 1 ? 'form-grid' : undefined}>
        {variants.length > 1 && <label>{t('unit')}
          <select value={activeVariant.id} disabled={busy} onChange={event => setVariantId(event.target.value)}>
            {variants.map(variant => <option key={variant.id} value={variant.id}>{unit(variant.unit)}</option>)}
          </select>
        </label>}
        <label>{t('scope')}
          <select value={scope} disabled={busy} onChange={event => setScope(event.target.value)}>
            {inventory.stores.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
            <option value="combined">{t('bothStores')}</option>
          </select>
        </label>
      </div>

      <label>{t('threshold')} ({unit(activeVariant.unit)})
        <input aria-label={t('threshold')} name="amount" inputMode="decimal" pattern={countQuantityPattern} required data-dialog-focus
          value={thresholdValue} disabled={busy}
          onChange={event => setThresholdDraft({ key: selectionKey, value: event.target.value })} />
      </label>

      {alertsQuery.loading && <p className="muted" role="status">{t('loadingAlerts')}</p>}
      {alertsQuery.error && <p className="error" role="alert">{alertsQuery.error}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="button-row">
        <button disabled={busy}>{t('saveThreshold')}</button>
        <button type="button" className="secondary" disabled={busy} onClick={close}>{t('cancel')}</button>
      </div>

      {itemRules.length > 0 && <section className="threshold-list">
        <strong className="section-label">{t('configuredThresholds')}</strong>
        <ul>
          {itemRules.map(rule => <li key={rule.itemId + ':' + rule.scope}>
            <button type="button" className="secondary threshold-rule" disabled={busy}
              onClick={() => { setVariantId(rule.itemId); setScope(rule.scope) }}>
              <span>{variants.length > 1 ? unit(rule.unit) + ' · ' : ''}{scopeLabel(rule.scope)}</span>
              <strong>{amount(rule.amount, rule.unit)}</strong>
            </button>
          </li>)}
        </ul>
      </section>}
    </form>
  </Modal>
}

/** Manager confirmation dialog to retire an active item when zero stock and deliveries remain. */
export function RemoveItemDialog({ productId, item, variants, inventory, close, saved }: {
  productId: string; item: Item; variants: Item[]; inventory: Inventory; close: () => void; saved: () => void
}) {
  const { t } = useLocale()
  const { post, busy, error, clearError } = useMutation()
  const hasActiveStock = variants.some(variant => variantInUse(inventory, variant.id))

  async function confirm() {
    if (busy || hasActiveStock) return
    clearError()
    const result = await post('retire_item', { productId })
    if (result) saved()
  }

  return <Modal title={t('removeItemTitle', { item: item.name })} close={close}>
    <div className="dialog-scroll stack">
      <p className={hasActiveStock ? 'status status-warn' : 'muted'}>
        {hasActiveStock ? t('removeItemHasStock') : t('removeItemConfirm')}
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="button-row">
        <button type="button" className="danger-button" disabled={busy || hasActiveStock} onClick={() => void confirm()} data-dialog-focus>
          {t('confirmRemoveItem')}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={close}>{t('cancel')}</button>
      </div>
    </div>
  </Modal>
}

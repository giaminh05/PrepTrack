import { useEffect, useRef, useState } from 'react'
import type { Inventory, Item, StockRow, Store } from '../../../supabase/functions/_shared/contracts'
import Icon from '../../components/Icon'
import PageHeading from '../../components/PageHeading'
import { fromFixedUnits, toFixedUnits } from '../../data/values'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import { appRoute } from '../../navigation'
import { AddItemDialog, EditOnHandDialog, EditThresholdDialog, EditUnitsDialog, RemoveItemDialog } from './InventoryDialogs'

function stockAmounts(rows: StockRow[], storeDays: ReadonlyMap<string, string>) {
  let physical = 0n
  let usable = 0n
  let expired = 0n
  let held = 0n
  for (const row of rows) {
    const quantity = toFixedUnits(row.quantity)
    const usableQuantity = toFixedUnits(row.usable)
    physical += quantity
    usable += usableQuantity
    const unavailable = quantity - usableQuantity
    if (unavailable <= 0n) continue
    const today = storeDays.get(row.storeId)
    if (today && row.label?.useBy && !row.label.needsReview && row.label.useBy < today) expired += unavailable
    else held += unavailable
  }
  return { physical, usable, expired, held }
}

export default function InventoryPage({ inventory, refresh, workingStore, workStores, stationStoreId, manager, actorId = '' }: {
  inventory: Inventory
  refresh: () => void
  workingStore?: Store
  workStores: Store[]
  stationStoreId?: string
  manager?: boolean
  actorId?: string
}) {
  const { t, time, amount, unit, category: categoryName } = useLocale()
  const requestedStore = new URLSearchParams(location.search).get('store')
  const [selectedStore, setSelectedStore] = useState(() => inventory.stores.find(store => store.id === requestedStore)?.id ?? 'combined')
  const storeId = stationStoreId ?? selectedStore
  const [query, setQuery] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [modal, setModal] = useState<{ kind: 'add' } | { kind: 'onHand' | 'units' | 'threshold' | 'remove'; productId: string } | null>(null)
  const [notice, setNotice] = useState<MessageKey | ''>('')
  const menuContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!openMenuId) return
    function closeOnOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menuContainerRef.current?.contains(event.target)) setOpenMenuId(null)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenMenuId(null)
    }
    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [openMenuId])
  const search = query.trim().toLocaleLowerCase()
  const scope = inventory.stores.find(store => store.id === storeId)
  const countStore = workStores.find(store => store.id === storeId) ?? workingStore
  const storeDays = new Map(inventory.stores.map(store => [store.id, store.today]))
  const lowByItem = new Map<string, string[]>()

  for (const flag of inventory.lowFlags ?? []) {
    if (storeId === 'combined' || flag.scope === storeId) {
      lowByItem.set(flag.itemId, [...(lowByItem.get(flag.itemId) ?? []), flag.scope])
    }
  }

  const rowsByItem = new Map<string, Inventory['stock']>()
  const countedAtByStore = new Map<string, string>()
  for (const row of inventory.stock) {
    if (storeId !== 'combined' && row.storeId !== storeId) continue
    const rows = rowsByItem.get(row.itemId) ?? []
    rows.push(row)
    rowsByItem.set(row.itemId, rows)
    const previousCount = countedAtByStore.get(row.storeId)
    if (row.countedAt && (!previousCount || Date.parse(row.countedAt) > Date.parse(previousCount))) {
      countedAtByStore.set(row.storeId, row.countedAt)
    }
  }

  const lowProducts = new Set(inventory.items.filter(item => lowByItem.has(item.id)).map(item => item.productId ?? item.id))
  const items = inventory.items.filter(item => (!onlyLow || lowProducts.has(item.productId ?? item.id))
    && [item.name, item.category, categoryName(item.category)].some(name => name.toLocaleLowerCase().includes(search)))
  const products = new Map<string, Item[]>()
  for (const item of items) {
    const id = item.productId ?? item.id
    const variants = products.get(id) ?? []
    variants.push(item)
    products.set(id, variants)
  }
  const storeName = (id: string) => inventory.stores.find(store => store.id === id)?.name ?? id
  const countStatus = (id: string) => {
    const countedAt = countedAtByStore.get(id)
    return countedAt ? t('lastCount', { when: time(countedAt) }) : t('notCounted')
  }

  return <>
    <PageHeading title={t('inventory')}
      detail={<><Icon name="pin" />{stationStoreId ? scope?.name : inventory.stores.map(store => store.name).join(' · ')}</>}
      actions={<>
        {manager && <a className="button secondary staff-link" data-app-link href={appRoute('staff')} title={t('staffSettings')}>
          <Icon name="staff" /><span>{t('staffSettings')}</span>
        </a>}
        <button type="button" className="icon-button outline" onClick={refresh} aria-label={t('refresh')} title={t('refresh')}>
          <Icon name="refresh" />
        </button>
      </>} />

    <section className="stock-browser" aria-label={t('inventory')}>
      <div className={'stock-tools' + (stationStoreId ? '' : ' stock-tools-with-scope')}>
        {!stationStoreId && <div className="segments stock-scope" role="group" aria-label={t('stockScope')}>
          <button type="button" aria-pressed={storeId === 'combined'} onClick={() => setSelectedStore('combined')}>{t('bothStores')}</button>
          {inventory.stores.map(store => <button key={store.id} type="button" aria-pressed={storeId === store.id}
            aria-label={t('viewStock', { store: store.name })} onClick={() => setSelectedStore(store.id)}>{store.name}</button>)}
        </div>}
        <div className="stock-search">
          <label className="search-field"><Icon name="search" />
            <input type="search" aria-label={t('search')} placeholder={t('search')} value={query}
              onChange={event => setQuery(event.target.value)} />
          </label>
          <button type="button" className="filter-toggle"
            aria-label={t('lowItems', { number: lowProducts.size }) + ' · ' + t('onlyLowStock')}
            aria-pressed={onlyLow} onClick={() => setOnlyLow(!onlyLow)}>
            <Icon name="warning" />
            <span className="stock-low-full">{t('lowItems', { number: lowProducts.size })}</span>
            <span className="stock-low-short">{t('low')} {lowProducts.size}</span>
          </button>
        </div>
        <div className="stock-footer">
          <div className="stock-meta"><Icon name="history" />
            <div className="stock-count-times">
              {scope ? <span>{countStatus(scope.id)}</span>
                : inventory.stores.map(store => <span key={store.id}>{store.name} · {countStatus(store.id)}</span>)}
            </div>
          </div>
          <div className="stock-footer-actions">
            {manager && <button type="button" className="secondary stock-add-item" onClick={() => { setOpenMenuId(null); setNotice(''); setModal({ kind: 'add' }) }}>
              <Icon name="plus" /><span>{t('addItem')}</span>
            </button>}
            {countStore && <a className="button text-button stock-count-link" data-app-link href={appRoute('count', { store: countStore.id })}>
              {t('countAt', { store: countStore.name })}
            </a>}
          </div>
        </div>
      </div>

      {notice && <p className="notice" role="status">{t(notice)}</p>}

      <div className="stock-groups" ref={menuContainerRef}>
        {Array.from(new Set(items.map(item => item.category))).map(category => <section key={category} className="inventory-group">
          <h2>{categoryName(category)}</h2>
          {Array.from(products.values()).filter(([item]) => item.category === category).map(variants => {
            const item = variants[0]
            const productId = item.productId ?? item.id
            const recordedVariants = variants.filter(variant => rowsByItem.has(variant.id))
            const unrecordedUnits = variants.filter(variant => !rowsByItem.has(variant.id)).map(variant => unit(variant.unit)).join(' · ')
            const allRows = variants.flatMap(variant => rowsByItem.get(variant.id) ?? [])
            const lowScopes = [...new Set(variants.flatMap(variant => lowByItem.get(variant.id) ?? []))]
            const affectedStores = lowScopes.filter(id => id !== 'combined').map(storeName).join(', ')
            const counted = allRows.flatMap(row => row.countedAt ? [row.countedAt] : []).sort().at(-1)
            const menuOpen = openMenuId === productId
            return <div key={item.id} className="item-row">
              <div>
                <strong>{item.name}</strong>
                {lowScopes.length > 0 && <small className="status status-warn">
                  {!scope && affectedStores && !lowScopes.includes('combined') ? t('lowAt', { stores: affectedStores }) : t('low')}
                </small>}
                {scope && counted && <small>{time(counted)}</small>}
              </div>
              <div className="item-row-tail">
                <div className="amount">
                  {recordedVariants.length === 0 ? <strong className="muted unknown-amount">{t('unrecorded')}</strong>
                    : recordedVariants.map(variant => {
                      const rows = rowsByItem.get(variant.id) ?? []
                      const { physical, usable, expired, held } = stockAmounts(rows, storeDays)
                      const usableAmount = amount(fromFixedUnits(usable), variant.unit)
                      return <div key={variant.id}>
                        <strong>{physical === usable ? usableAmount : t('usableStock', { amount: usableAmount })}</strong>
                        {physical !== usable && <small>{t('physicalStock', { amount: amount(fromFixedUnits(physical), variant.unit) })}</small>}
                        {expired > 0n && <small className="status status-warn">
                          {t('expiredStock', { amount: amount(fromFixedUnits(expired), variant.unit) })}
                        </small>}
                        {held > 0n && <small className="status status-warn">
                          {t('heldStock', { amount: amount(fromFixedUnits(held), variant.unit) })}
                        </small>}
                        {storeId === 'combined' && new Set(rows.map(row => row.storeId)).size < inventory.stores.length
                          && <small>{t('missingStore')}</small>}
                      </div>
                    })}
                  {recordedVariants.length > 0 && unrecordedUnits && <small>{t('unrecorded')} ({unrecordedUnits})</small>}
                </div>
                {manager && <div className="item-edit">
                  <button type="button" className="secondary item-edit-button" aria-expanded={menuOpen} aria-haspopup="menu"
                    aria-label={t('editItemNamed', { item: item.name })}
                    onClick={() => setOpenMenuId(current => current === productId ? null : productId)}>
                    <Icon name="edit" /><span>{t('editItem')}</span>
                  </button>
                  {menuOpen && <div role="menu" aria-label={t('editActionsFor', { item: item.name })} className="item-edit-menu">
                    <button type="button" role="menuitem" onClick={() => {
                      setOpenMenuId(null); setNotice(''); setModal({ kind: 'onHand', productId })
                    }}>{t('editOnHand')}</button>
                    <button type="button" role="menuitem" onClick={() => {
                      setOpenMenuId(null); setNotice(''); setModal({ kind: 'units', productId })
                    }}>{t('editUnits')}</button>
                    <button type="button" role="menuitem" onClick={() => {
                      setOpenMenuId(null); setNotice(''); setModal({ kind: 'threshold', productId })
                    }}>{t('editThreshold')}</button>
                    <button type="button" role="menuitem" className="danger-menu-item" onClick={() => {
                      setOpenMenuId(null); setNotice(''); setModal({ kind: 'remove', productId })
                    }}>{t('removeItem')}</button>
                  </div>}
                </div>}
              </div>
            </div>
          })}
        </section>)}
        {items.length === 0 && <p className="panel empty-state">{t(onlyLow ? 'noLowMatches' : 'noMatches')}</p>}
      </div>
    </section>

    {manager && modal?.kind === 'add' && <AddItemDialog close={() => setModal(null)} saved={() => {
      setModal(null); setNotice('itemCreated'); refresh()
    }} />}
    {manager && modal && modal.kind !== 'add' && (() => {
      const variants = inventory.items.filter(entry => (entry.productId ?? entry.id) === modal.productId)
      if (variants.length === 0) return null
      if (modal.kind === 'onHand') {
        return <EditOnHandDialog item={variants[0]} variants={variants} inventory={inventory}
          initialStoreId={storeId !== 'combined' ? storeId : (inventory.stores[0]?.id ?? 'norcross')}
          close={() => setModal(null)} saved={() => { setModal(null); setNotice('onHandSaved'); refresh() }} />
      }
      if (modal.kind === 'units') {
        return <EditUnitsDialog productId={modal.productId} variants={variants} inventory={inventory}
          close={() => setModal(null)} saved={keepOpen => {
            if (!keepOpen) setModal(null)
            setNotice('unitUpdated')
            refresh()
          }} />
      }
      if (modal.kind === 'threshold') {
        return <EditThresholdDialog item={variants[0]} variants={variants} inventory={inventory}
          initialStoreId={storeId} actorId={actorId}
          close={() => setModal(null)} saved={() => { setModal(null); setNotice('thresholdSaved'); refresh() }} />
      }
      return <RemoveItemDialog productId={modal.productId} item={variants[0]} variants={variants} inventory={inventory}
        close={() => setModal(null)} saved={() => { setModal(null); setNotice('itemRemoved'); refresh() }} />
    })()}
  </>
}

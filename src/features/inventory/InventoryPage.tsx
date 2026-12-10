import { useState } from 'react'
import type { Inventory, Item, Store } from '../../../supabase/functions/_shared/contracts'
import Icon from '../../components/Icon'
import { sumQuantities } from '../../data/values'
import { useLocale } from '../../locale'
import { appRoute } from '../../navigation'

export default function InventoryPage({ inventory, refresh, workingStore, workStores, stationStoreId, manager }: {
  inventory: Inventory
  refresh: () => void
  workingStore?: Store
  workStores: Store[]
  stationStoreId?: string
  manager?: boolean
}) {
  const { t, time, amount, unit, date, category: categoryName } = useLocale()
  const requestedStore = new URLSearchParams(location.search).get('store')
  const [selectedStore, setSelectedStore] = useState(() => inventory.stores.find(store => store.id === requestedStore)?.id ?? 'combined')
  const storeId = stationStoreId ?? selectedStore
  const [query, setQuery] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const search = query.trim().toLocaleLowerCase()
  const scope = inventory.stores.find(store => store.id === storeId)
  const countStore = workStores.find(store => store.id === storeId) ?? workingStore
  const prepStore = workingStore && workStores.find(store => store.id === workingStore.id)
  const lowByItem = new Map<string, string[]>()

  for (const flag of inventory.lowFlags ?? []) {
    if (storeId === 'combined' || flag.scope === storeId) {
      lowByItem.set(flag.itemId, [...(lowByItem.get(flag.itemId) ?? []), flag.scope])
    }
  }

  const rowsByItem = new Map<string, Inventory['stock']>()
  const countedAt: string[] = []
  for (const row of inventory.stock) {
    if (storeId !== 'combined' && row.storeId !== storeId) continue
    const rows = rowsByItem.get(row.itemId) ?? []
    rows.push(row)
    rowsByItem.set(row.itemId, rows)
    if (row.countedAt) countedAt.push(row.countedAt)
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
  const lastCountedAt = countedAt.sort().at(-1)
  const storeName = (id: string) => inventory.stores.find(store => store.id === id)?.name ?? id

  return <>
    <div className="page-heading">
      <div><h1>{t('inventory')}</h1><p className="muted">{stationStoreId ? scope?.name : inventory.stores.map(store => store.name).join(' · ')}</p></div>
      <button type="button" className="icon-button outline" onClick={refresh} aria-label={t('refresh')} title={t('refresh')}>
        <Icon name="refresh" />
      </button>
    </div>

    <section className={'inventory-workflow' + (countStore ? '' : ' without-count')}>
      {countStore && <div className="count-hero">
        <div className="hero-copy">
          <span className="hero-date"><Icon name="time" />{date(countStore.today)}</span>
          <h2>{t('countAt', { store: countStore.name })}</h2>
          <a className="button hero-action" data-app-link href={appRoute('count', { store: countStore.id })}>{t('openCount')}</a>
        </div>
      </div>}
      <div className="quick-actions">
        {prepStore && <a className="quick-action" data-app-link href={appRoute('prep', { store: prepStore.id })}>
          <span className="quick-icon"><Icon name="prep" /></span>
          <span><strong>{t('prep')}</strong><small>{t('prepShortcut')}</small></span>
          <Icon name="right" className="icon shortcut-arrow" />
        </a>}
        <a className="quick-action" data-app-link href={appRoute('transfer')}>
          <span className="quick-icon"><Icon name="transfer" /></span>
          <span><strong>{t('transfer')}</strong><small>{t('transferShortcut')}</small></span>
          <Icon name="right" className="icon shortcut-arrow" />
        </a>
      </div>
    </section>
    {manager && <div><a className="button secondary" data-app-link href={appRoute('staff')}>{t('staffSettings')}</a></div>}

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
          <button type="button" className="filter-toggle" aria-label={t('onlyLowStock')} aria-pressed={onlyLow}
            onClick={() => setOnlyLow(!onlyLow)}><Icon name="warning" />{t('lowItems', { number: lowProducts.size })}</button>
        </div>
        <p className="stock-meta muted">{lastCountedAt ? t('lastCount', { when: time(lastCountedAt) }) : t('notCounted')}</p>
      </div>

      <div className="stock-groups">
        {Array.from(new Set(items.map(item => item.category))).map(category => <section key={category} className="inventory-group">
          <h2>{categoryName(category)}</h2>
          {Array.from(products.values()).filter(([item]) => item.category === category).map(variants => {
            const item = variants[0]
            const allRows = variants.flatMap(variant => rowsByItem.get(variant.id) ?? [])
            const lowScopes = [...new Set(variants.flatMap(variant => lowByItem.get(variant.id) ?? []))]
            const affectedStores = lowScopes.filter(id => id !== 'combined').map(storeName).join(', ')
            const counted = allRows.flatMap(row => row.countedAt ? [row.countedAt] : []).sort().at(-1)
            return <div key={item.id} className="item-row">
              <div>
                <strong>{item.name}</strong>
                {lowScopes.length > 0 && <small className="status status-warn">
                  {!scope && affectedStores && !lowScopes.includes('combined') ? t('lowAt', { stores: affectedStores }) : t('low')}
                </small>}
                {scope && counted && <small>{time(counted)}</small>}
              </div>
              <div className="amount">{variants.map(variant => {
                const rows = rowsByItem.get(variant.id) ?? []
                const usable = sumQuantities(rows.map(row => row.usable))
                const physical = sumQuantities(rows.map(row => row.quantity))
                const unknown = (variant.productId ? unit(variant.unit) + ' · ' : '') + t('unrecorded')
                return <div key={variant.id}>
                  <strong className={!rows.length ? 'muted unknown-amount' : ''}>{rows.length ? amount(usable, variant.unit) : unknown}</strong>
                  {physical !== usable && <small>{t('physicalStock', { amount: amount(physical, variant.unit) })}</small>}
                  {rows.length > 0 && storeId === 'combined' && new Set(rows.map(row => row.storeId)).size < inventory.stores.length
                    && <small>{t('missingStore')}</small>}
                </div>
              })}</div>
            </div>
          })}
        </section>)}
        {items.length === 0 && <p className="panel empty-state">{t(onlyLow ? 'noLowMatches' : 'noMatches')}</p>}
      </div>
    </section>
  </>
}

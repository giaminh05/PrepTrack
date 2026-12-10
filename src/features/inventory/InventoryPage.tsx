import { useState } from 'react'
import type { Inventory, Item, Store } from '../../../supabase/functions/_shared/contracts'
import Icon from '../../components/Icon'
import PageHeading from '../../components/PageHeading'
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

    {countStore && <section className="count-hero" aria-labelledby="inventory-count-title">
      <div className="hero-copy">
        <span className="hero-date"><Icon name="calendar" />{date(countStore.today)}</span>
        <h2 id="inventory-count-title">{t('countAt', { store: countStore.name })}</h2>
        <a className="button hero-action" data-app-link href={appRoute('count', { store: countStore.id })}>
          {t('openCount')}<Icon name="right" />
        </a>
      </div>
      <div className="count-cover" aria-hidden="true" />
    </section>}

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
        <p className="stock-meta"><Icon name="history" />{lastCountedAt ? t('lastCount', { when: time(lastCountedAt) }) : t('notCounted')}</p>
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

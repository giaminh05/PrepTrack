import { useState } from 'react'
import type { Inventory } from '../../../supabase/functions/_shared/contracts'
import { sumQuantities } from '../../data/values'
import { useLocale } from '../../locale'

export default function InventoryPage({ inventory, refresh }: { inventory: Inventory; refresh: () => void }) {
  const { t, time, amount, category: categoryName } = useLocale()
  const [storeId, setStoreId] = useState('combined')
  const [query, setQuery] = useState('')
  const search = query.trim().toLocaleLowerCase()
  const items = inventory.items.filter(item => [item.name, item.category, categoryName(item.category)]
    .some(name => name.toLocaleLowerCase().includes(search)))
  const scope = inventory.stores.find(store => store.id === storeId)

  return <>
    <div className="page-heading"><div><h1>{t('inventory')}</h1><p className="muted">{t('inventoryCaption')}</p></div>
      <button className="secondary" onClick={refresh}>{t('refresh')}</button></div>
    <div className="store-grid">
      {inventory.stores.map(store => {
        const dates = inventory.stock.filter(row => row.storeId === store.id)
          .flatMap(row => row.countedAt ? [row.countedAt] : []).sort()
        return <button key={store.id} type="button" className={'store-card' + (storeId === store.id ? ' selected' : '')}
          aria-label={t('viewStock', { store: store.name })} aria-pressed={storeId === store.id} onClick={() => setStoreId(store.id)}>
          <strong>{store.name}</strong><small>{time(dates.at(-1) ?? null)}</small>
        </button>
      })}
    </div>
    <div className="filters">
      <button className={storeId === 'combined' ? '' : 'secondary'} aria-pressed={storeId === 'combined'} onClick={() => setStoreId('combined')}>{t('bothStores')}</button>
      <input aria-label={t('search')} placeholder={t('search')} value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    {Array.from(new Set(items.map(item => item.category))).map(category =>
      <section key={category} className="panel inventory-group">
        <h2>{categoryName(category)}</h2>
        {items.filter(item => item.category === category).map(item => {
          const allRows = inventory.stock.filter(row => row.itemId === item.id && (storeId === 'combined' || row.storeId === storeId))
          const usable = sumQuantities(allRows.map(row => row.usable))
          const seen = allRows.length > 0
          const low = inventory.lowFlags?.some(flag => flag.itemId === item.id && flag.scope === storeId)
          const physical = sumQuantities(allRows.map(row => row.quantity))
          const storeCoverage = new Set(allRows.map(row => row.storeId)).size
          return <div key={item.id} className="item-row">
            <div><strong>{item.name}</strong>{scope && <small>{time(allRows.flatMap(row => row.countedAt ? [row.countedAt] : []).sort().at(-1) ?? null)}</small>}</div>
            <div className="amount">
              {seen ? amount(usable, item.unit) : t('unrecorded')}
              {low && <small className="status status-warn">{t('low')}</small>}
              {seen && physical !== usable && <small>{t('physicalStock', { amount: amount(physical, item.unit) })}</small>}
              {seen && storeId === 'combined' && storeCoverage < inventory.stores.length && <small>{t('missingStore')}</small>}
            </div>
          </div>
        })}
      </section>)}
    {items.length === 0 && <p className="panel">{t('noMatches')}</p>}
  </>
}

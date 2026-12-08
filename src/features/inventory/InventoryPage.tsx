import { useState } from 'react'
import type { Inventory } from '../../../supabase/functions/_shared/contracts'
import { localTime, quantityLabel, sumQuantities } from '../../data/values'

export default function InventoryPage({ inventory, refresh }: { inventory: Inventory; refresh: () => void }) {
  const [storeId, setStoreId] = useState('combined')
  const [query, setQuery] = useState('')
  const search = query.trim().toLocaleLowerCase()
  const items = inventory.items.filter(item => item.name.toLocaleLowerCase().includes(search) || item.category.toLowerCase().includes(search))
  const scope = inventory.stores.find(store => store.id === storeId)

  return <>
    <div className="page-heading"><div><h1>Tồn kho</h1><p className="muted">Số lượng theo sổ và lần kiểm kê gần nhất</p></div>
      <button className="secondary" onClick={refresh}>Làm mới</button></div>
    <div className="store-grid">
      {inventory.stores.map(store => {
        const dates = inventory.stock.filter(row => row.storeId === store.id)
          .flatMap(row => row.countedAt ? [row.countedAt] : []).sort()
        return <button key={store.id} type="button" className={'store-card' + (storeId === store.id ? ' selected' : '')}
          aria-label={'Xem tồn ' + store.name} aria-pressed={storeId === store.id} onClick={() => setStoreId(store.id)}>
          <strong>{store.name}</strong><small>{localTime(dates.at(-1) ?? null, store.timezone)}</small>
        </button>
      })}
    </div>
    <div className="filters">
      <button className={storeId === 'combined' ? '' : 'secondary'} aria-pressed={storeId === 'combined'} onClick={() => setStoreId('combined')}>Cả hai tiệm</button>
      <input aria-label="Tìm món" placeholder="Tìm món" value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    {Array.from(new Set(items.map(item => item.category))).map(category =>
      <section key={category} className="panel inventory-group">
        <h2>{category}</h2>
        {items.filter(item => item.category === category).map(item => {
          const allRows = inventory.stock.filter(row => row.itemId === item.id && (storeId === 'combined' || row.storeId === storeId))
          const usable = sumQuantities(allRows.map(row => row.usable))
          const seen = allRows.length > 0
          const low = inventory.lowFlags?.some(flag => flag.itemId === item.id && flag.scope === storeId)
          const physical = sumQuantities(allRows.map(row => row.quantity))
          const storeCoverage = new Set(allRows.map(row => row.storeId)).size
          return <div key={item.id} className="item-row">
            <div><strong>{item.name}</strong>{scope && <small>{localTime(allRows.flatMap(row => row.countedAt ? [row.countedAt] : []).sort().at(-1) ?? null, scope.timezone)}</small>}</div>
            <div className="amount">
              {seen ? quantityLabel(usable, item.unit) : 'Chưa ghi nhận'}
              {low && <small className="status status-warn">Sắp hết</small>}
              {seen && physical !== usable && <small>Thực có {quantityLabel(physical,item.unit)}</small>}
              {seen && storeId === 'combined' && storeCoverage < inventory.stores.length && <small>Thiếu số một chi nhánh</small>}
            </div>
          </div>
        })}
      </section>)}
    {items.length === 0 && <p className="panel">Không tìm thấy món phù hợp.</p>}
  </>
}

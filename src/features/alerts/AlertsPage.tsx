import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Actor, Inventory } from '../../../supabase/functions/_shared/contracts'
import { localTime, quantityLabel, unitLabel } from '../../data/values'
import { useMutation, useQuery } from '../../data/useWorkflow'
import { disableDevicePush, enableDevicePush } from './pushSubscriptions'

type Rule = { itemId: string; itemName: string; scope: string; amount: string; unit: string }
type Event = { id: string; itemName: string; scope: string; quantity: string; unit: string; openedAt: string; closedAt: string | null }
type Issue = { id: string; itemName: string; storeId: string; kind: string; reason: string; actor: string; quantity: string | null; unit: string; createdAt: string }
type AlertData = { rules: Rule[]; alerts: Event[]; issues: Issue[] }
const scopeName = (scope: string) => scope === 'combined' ? 'Cả hai tiệm' : scope === 'duluth' ? 'Duluth' : 'Norcross'

function ManagerAlerts({ actor, inventory }: { actor: Actor; inventory: Inventory }) {
  const data = useQuery<AlertData>('read_alerts', actor.id)
  const [itemId, setItemId] = useState(inventory.items[0]?.id ?? '')
  const item = inventory.items.find(entry => entry.id === itemId)
  const [scope, setScope] = useState('norcross')
  const [notice, setNotice] = useState('')
  const [pushBusy, setPushBusy] = useState(false)
  const [pushError, setPushError] = useState('')
  const { post, busy, error } = useMutation()

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!item) return
    const form = event.currentTarget
    const values = new FormData(form)
    const value = String(values.get('amount')).trim().replace(',', '.')
    const result = await post('set_threshold', { itemId, scope, quantity: { value, unitId: item.unit } })
    if (result) { setNotice('Đã lưu ngưỡng.'); data.reload() }
  }
  async function managePush(enable: boolean) {
    setPushBusy(true)
    setPushError('')
    try {
      if (enable) await enableDevicePush(actor.id)
      else await disableDevicePush(actor.id)
      setNotice(enable ? 'Đã bật thông báo cho thiết bị.' : 'Đã tắt thông báo cho thiết bị.')
    } catch (failure) {
      setPushError(failure instanceof Error ? failure.message : 'Chưa cập nhật được thông báo.')
    } finally { setPushBusy(false) }
  }

  return <>
    <h1>Cảnh báo</h1>
    {notice && <p className="notice" role="status">{notice}</p>}
    {data.error && <p className="error" role="alert">{data.error}</p>}
    <section className="panel">
      <h2>Thông báo trên điện thoại</h2>
      <div className="button-row">
        <button disabled={pushBusy} onClick={() => void managePush(true)}>Bật thông báo</button>
        <button className="secondary" disabled={pushBusy} onClick={() => void managePush(false)}>Tắt trên thiết bị này</button>
      </div>
      {pushError && <p className="error" role="alert">{pushError}</p>}
    </section>
    <form className="panel" onSubmit={save}>
      <h2>Ngưỡng sắp hết</h2>
      <label>Món<select value={itemId} onChange={event => setItemId(event.target.value)}>
        {inventory.items.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
      <div className="form-grid">
        <label>Phạm vi<select value={scope} onChange={event => setScope(event.target.value)}>
          <option value="norcross">Norcross</option><option value="duluth">Duluth</option><option value="combined">Cả hai tiệm</option>
        </select></label>
        <label>Ngưỡng sắp hết ({unitLabel(item?.unit ?? '')})
          <input aria-label="Ngưỡng sắp hết" key={itemId + ':' + scope} name="amount" inputMode="decimal" required
            defaultValue={data.value?.rules.find(rule => rule.itemId === itemId && rule.scope === scope)?.amount ?? ''} />
        </label>
      </div>
      <button disabled={busy || !item}>Lưu ngưỡng</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
    <section className="stack"><h2>Món cần bổ sung</h2>
      {data.value?.alerts.length === 0 && <p className="muted">Chưa có cảnh báo sắp hết.</p>}
      {data.value?.alerts.map(alert => <article className="panel" key={alert.id}>
        <div className="item-title"><strong>{alert.itemName} · {scopeName(alert.scope)}</strong>
          <span className={'status' + (alert.closedAt ? '' : ' status-warn')}>{alert.closedAt ? 'Đã phục hồi' : 'Sắp hết'}</span></div>
        <small>{quantityLabel(alert.quantity,alert.unit)} khi báo · {localTime(alert.openedAt, inventory.stores[0]?.timezone ?? 'UTC')}</small>
      </article>)}
    </section>
    <section className="stack"><h2>Xử lý hũ</h2>
      {data.value?.issues.length === 0 && <p className="muted">Chưa có ghi nhận xử lý hũ.</p>}
      {data.value?.issues.map(issue => <article className="panel" key={issue.id}>
        <div className="item-title"><strong>{issue.itemName} · {scopeName(issue.storeId)}</strong>
          <span className="status">{issue.kind === 'expired_disposed' ? 'Đã bỏ' : issue.kind === 'resolved' ? 'Đã xử lý' : 'Cần kiểm tra'}</span></div>
        <small>{issue.actor} · {localTime(issue.createdAt,inventory.stores[0]?.timezone ?? 'UTC')}
          {issue.quantity && ' · ' + quantityLabel(issue.quantity,issue.unit)}</small>
        <p>{issue.reason}</p>
      </article>)}
    </section>
  </>
}
export default function AlertsPage({ actor, inventory }: { actor: Actor; inventory: Inventory }) {
  return actor.role === 'manager' ? <ManagerAlerts actor={actor} inventory={inventory} /> :
    <><h1>Cảnh báo</h1><p className="panel">Quản lý phụ trách cấu hình và nhận cảnh báo.</p></>
}

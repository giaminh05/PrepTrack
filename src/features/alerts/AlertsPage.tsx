import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Actor, Inventory } from '../../../supabase/functions/_shared/contracts'
import { errorKey } from '../../data/api'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import { useMutation, useQuery } from '../../data/useWorkflow'
import { disableDevicePush, enableDevicePush } from './pushSubscriptions'
import Icon from '../../components/Icon'
import PageHeading from '../../components/PageHeading'

type Rule = { itemId: string; itemName: string; scope: string; amount: string; unit: string }
type Event = { id: string; itemName: string; scope: string; quantity: string; unit: string; openedAt: string; closedAt: string | null }
type Issue = { id: string; itemName: string; storeId: string; kind: string; reason: string; actor: string; quantity: string | null; unit: string; createdAt: string }
type AlertData = { rules: Rule[]; alerts: Event[]; issues: Issue[] }

function ManagerAlerts({ actor, inventory }: { actor: Actor; inventory: Inventory }) {
  const { t, time, unit, amount, record } = useLocale()
  const scopeName = (scope: string) => scope === 'combined' ? t('bothStores') : scope === 'duluth' ? 'Duluth' : 'Norcross'
  const data = useQuery<AlertData>('read_alerts', actor.id)
  const [itemId, setItemId] = useState(inventory.items[0]?.id ?? '')
  const item = inventory.items.find(entry => entry.id === itemId)
  const [scope, setScope] = useState('norcross')
  const [notice, setNotice] = useState<MessageKey | ''>('')
  const [pushBusy, setPushBusy] = useState(false)
  const [pushError, setPushError] = useState<MessageKey | ''>('')
  const { post, busy, error } = useMutation()
  const active = (data.value?.alerts ?? []).filter(alert => !alert.closedAt)
  const archived = (data.value?.alerts ?? []).filter(alert => alert.closedAt)
  const jarActivity = (data.value?.issues ?? []).filter(issue => issue.kind === 'expired_disposed' || issue.kind === 'resolved')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!item) return
    const form = event.currentTarget
    const values = new FormData(form)
    const value = String(values.get('amount')).trim().replace(',', '.')
    const result = await post('set_threshold', { itemId, scope, quantity: { value, unitId: item.unit } })
    if (result) { setNotice('thresholdSaved'); data.reload() }
  }
  async function managePush(enable: boolean) {
    setPushBusy(true)
    setPushError('')
    try {
      if (enable) await enableDevicePush(actor.id)
      else await disableDevicePush(actor.id)
      setNotice(enable ? 'pushEnabled' : 'pushDisabled')
    } catch (failure) {
      setPushError(errorKey(failure, 'pushFailed'))
    } finally { setPushBusy(false) }
  }

  function alertCard(alert: Event) {
    return <article className="panel" key={alert.id}>
      <div className="item-title">
        <div><strong>{alert.itemName}</strong><br /><small>{scopeName(alert.scope)}</small></div>
        <span className={'status' + (alert.closedAt ? '' : ' status-warn')}>
          <Icon name={alert.closedAt ? 'check' : 'warning'} />{t(alert.closedAt ? 'recovered' : 'low')}
        </span>
      </div>
      <small>{t('atAlert', { amount: amount(alert.quantity, alert.unit) })} · {time(alert.openedAt)}</small>
    </article>
  }

  return <>
    <PageHeading title={t('alerts')} />
    {notice && <p className="notice" role="status">{t(notice)}</p>}
    {data.error && <p className="error" role="alert">{data.error}</p>}
    <section className="alerts-list">
      <h2>{t('replenish')}</h2>
      {data.loading && <p className="muted" role="status">{t('loadingAlerts')}</p>}
      {data.value && active.length === 0 && <p className="panel empty-state">{t('noLowStock')}</p>}
      {active.map(alertCard)}
    </section>
    <details className="panel settings-panel" open={data.value?.rules.length === 0}>
      <summary><Icon name="alerts" />{t('alertSettings')}<Icon name="chevron" className="icon summary-tail" /></summary>
      <section className="stack">
      <h2>{t('phoneNotifications')}</h2>
      <div className="button-row">
        <button disabled={pushBusy} onClick={() => void managePush(true)}>{t('enablePush')}</button>
        <button className="secondary" disabled={pushBusy} onClick={() => void managePush(false)}>{t('disablePush')}</button>
      </div>
      {pushError && <p className="error" role="alert">{t(pushError)}</p>}
    </section>
    <form className="stack" onSubmit={save}>
      <h2>{t('threshold')}</h2>
      <label>{t('item')}<select value={itemId} onChange={event => setItemId(event.target.value)}>
        {inventory.items.map(entry => <option key={entry.id} value={entry.id}>
          {entry.name}{entry.productId && ' · ' + unit(entry.unit)}
        </option>)}</select></label>
      <div className="form-grid">
        <label>{t('scope')}<select value={scope} onChange={event => setScope(event.target.value)}>
          <option value="norcross">Norcross</option><option value="duluth">Duluth</option><option value="combined">{t('bothStores')}</option>
        </select></label>
        <label>{t('threshold')} ({unit(item?.unit ?? '')})
          <input aria-label={t('threshold')} key={itemId + ':' + scope} name="amount" inputMode="decimal" required
            defaultValue={data.value?.rules.find(rule => rule.itemId === itemId && rule.scope === scope)?.amount ?? ''} />
        </label>
      </div>
      <button disabled={busy || !item}>{t('saveThreshold')}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
    {data.value && data.value.rules.length > 0 && <section className="threshold-list">
      <h2>{t('configuredThresholds')}</h2>
      <ul>
        {data.value.rules.map(rule => <li key={rule.itemId + ':' + rule.scope}>
          <button type="button" className="secondary threshold-rule" onClick={() => { setItemId(rule.itemId); setScope(rule.scope) }}>
            <span>{rule.itemName} · {scopeName(rule.scope)}</span>
            <strong>{amount(rule.amount, rule.unit)}</strong>
          </button>
        </li>)}
      </ul>
    </section>}
    </details>
    <section className="stack"><h2>{t('jarActions')}</h2>
      {data.value && jarActivity.length === 0 && <p className="muted">{t('noJarActions')}</p>}
      {jarActivity.map(issue => <article className="panel" key={issue.id}>
        <div className="item-title"><strong>{issue.itemName} · {scopeName(issue.storeId)}</strong>
          <span className="status">{t(issue.kind === 'expired_disposed' ? 'discarded' : 'resolved')}</span></div>
        <small>{issue.actor} · {time(issue.createdAt)}
          {issue.quantity && ' · ' + amount(issue.quantity, issue.unit)}</small>
        <p>{record(issue.reason)}</p>
      </article>)}
    </section>
    {archived.length > 0 && <section className="alerts-list"><h2>{t('restoredAlerts')}</h2>{archived.map(alertCard)}</section>}
  </>
}
export default function AlertsPage({ actor, inventory }: { actor: Actor; inventory: Inventory }) {
  const { t } = useLocale()
  return actor.role === 'manager' ? <ManagerAlerts actor={actor} inventory={inventory} /> :
    <><PageHeading title={t('alerts')} /><p className="panel">{t('managerAlerts')}</p></>
}

import { useState } from 'react'
import type { Actor } from '../../../supabase/functions/_shared/contracts'
import { errorKey } from '../../data/api'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import { useQuery } from '../../data/useWorkflow'
import { disableDevicePush, enableDevicePush } from './pushSubscriptions'
import Icon from '../../components/Icon'
import PageHeading from '../../components/PageHeading'

type Event = { id: string; itemName: string; scope: string; quantity: string; unit: string; openedAt: string; closedAt: string | null }
type Issue = { id: string; itemName: string; storeId: string; kind: string; reason: string; actor: string; quantity: string | null; unit: string; createdAt: string }
type AlertData = { alerts: Event[]; issues: Issue[] }

function ManagerAlerts({ actor }: { actor: Actor }) {
  const { t, time, amount, record } = useLocale()
  const scopeName = (scope: string) => scope === 'combined' ? t('bothStores') : scope === 'duluth' ? 'Duluth' : 'Norcross'
  const data = useQuery<AlertData>('read_alerts', actor.id)
  const [notice, setNotice] = useState<MessageKey | ''>('')
  const [pushBusy, setPushBusy] = useState(false)
  const [pushError, setPushError] = useState<MessageKey | ''>('')
  const active = (data.value?.alerts ?? []).filter(alert => !alert.closedAt)
  const archived = (data.value?.alerts ?? []).filter(alert => alert.closedAt)
  const jarActivity = (data.value?.issues ?? []).filter(issue => issue.kind === 'expired_disposed' || issue.kind === 'resolved')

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
    <details className="panel settings-panel">
      <summary><Icon name="alerts" />{t('phoneNotifications')}<Icon name="chevron" className="icon summary-tail" /></summary>
      <section className="stack">
        <div className="button-row">
          <button disabled={pushBusy} onClick={() => void managePush(true)}>{t('enablePush')}</button>
          <button className="secondary" disabled={pushBusy} onClick={() => void managePush(false)}>{t('disablePush')}</button>
        </div>
        {pushError && <p className="error" role="alert">{t(pushError)}</p>}
      </section>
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
export default function AlertsPage({ actor }: { actor: Actor }) {
  const { t } = useLocale()
  return actor.role === 'manager' ? <ManagerAlerts actor={actor} /> :
    <><PageHeading title={t('alerts')} /><p className="panel">{t('managerAlerts')}</p></>
}

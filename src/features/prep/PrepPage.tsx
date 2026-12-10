import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Inventory, JarLabel as Label, StockRow, Store, UserContext } from '../../../supabase/functions/_shared/contracts'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import DateField from '../../components/DateField'
import Icon from '../../components/Icon'
import { useNewJarFocus } from '../../components/useNewJarFocus'
import { appRoute } from '../../navigation'
import { useMutation, useQuery } from '../../data/useWorkflow'
import JarLabel from './JarLabel'
import { useJarChange, type JarChange } from './useJarChange'

type Job = { id: string; itemId: string; itemName: string; assignedTo: string; plannedQuantity: string; unit: string; completedAt: string | null }
const decimal = (value: FormDataEntryValue | null) => String(value ?? '').trim().replace(',', '.')

function Assignment({ context, inventory, done }: { context: UserContext; inventory: Inventory; done: () => void }) {
  const { t, unit } = useLocale()
  const items = inventory.items.filter(item => item.prep)
  const [selected, setSelected] = useState(items[0]?.id ?? '')
  const item = items.find(entry => entry.id === selected)
  const { post, busy, error } = useMutation()
  if (!item) return null
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const handle = event.currentTarget
    const values = new FormData(handle)
    const result = await post('assign_prep', { itemId: selected, assignedUserId: values.get('staff'),
      quantity: { value: decimal(values.get('quantity')), unitId: item!.unit } })
    if (result) { handle.reset(); done() }
  }
  return <details className="panel">
    <summary><Icon name="plus" />{t('assignPrep')}<Icon name="chevron" className="icon summary-tail" /></summary>
    <form className="stack" onSubmit={submit}>
      <label>{t('prepItem')}<select value={selected} onChange={event => setSelected(event.target.value)}>
        {items.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
      <label>{t('assignee')}<select name="staff" required>
        {context.staff.filter(member => member.stores.includes('norcross')).map(member =>
          <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
      <label>{t('prepAmount', { unit: unit(item.unit) })}<input name="quantity" inputMode="decimal" required /></label>
      <button disabled={busy}>{t('assign')}</button>{error && <p className="error" role="alert">{error}</p>}
    </form>
  </details>
}

function BatchForm({ inventory, store, jobs, manager, done }: {
  inventory: Inventory; store: Store; jobs: Job[]; manager: boolean; done: (labels: Label[]) => void
}) {
  const { t, unit, area: areaName } = useLocale()
  const items = inventory.items.filter(item => item.prep)
  const [jobId, setJobId] = useState(manager ? '' : jobs[0]?.id ?? '')
  const [itemId, setItemId] = useState(items[0]?.id ?? '')
  const [preparedOn, setPreparedOn] = useState(store.today)
  const [rows, setRows] = useState(1)
  const { newJarInput, revealJar } = useNewJarFocus()
  const job = jobs.find(entry => entry.id === jobId)
  const jobUnavailable = Boolean(jobId && !job)
  const chosen = items.find(item => item.id === (job?.itemId ?? itemId))
  const areas = inventory.areas.filter(area => area.storeId === store.id)
  const { post, busy, error } = useMutation()
  if (!chosen || !manager && !job) return <p className="muted">{t('noAssignment')}</p>
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (jobUnavailable) return
    const form = event.currentTarget
    const values = new FormData(form)
    const result = await post<{ jars: Label[] }>('finish_prep', {
      jobId: jobId || undefined, itemId: chosen!.id, preparedOn, areaId: values.get('area'),
      jars: Array.from({ length: rows }, (_, i) => ({ quantity: { value: decimal(values.get('amount' + i)), unitId: values.get('unit' + i) } })),
    })
    if (result) { form.reset(); setJobId(''); setRows(1); setPreparedOn(store.today); done(result.value.jars) }
  }
  return <form className="panel batch-form" onSubmit={submit}>
    <h2>{t('newBatch')}</h2>
    {(jobs.length > 0 || jobUnavailable) && <label>{t('assignedWork')}<select value={jobId} onChange={event => setJobId(event.target.value)}>
      {manager && <option value="">{t('selfPrep')}</option>}
      {jobUnavailable && <option value={jobId} disabled>{t('assignmentUnavailable')}</option>}
      {jobs.map(entry => <option key={entry.id} value={entry.id}>{entry.itemName} · {entry.assignedTo}</option>)}</select></label>}
    {!job && <label>{t('item')}<select value={itemId} onChange={event => setItemId(event.target.value)}>
      {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    <div className="batch-details"><DateField label={t('preparedOn')} value={preparedOn}
      onChange={setPreparedOn} max={store.today} disabled={busy} required />
      <label>{t('place')}<select name="area" defaultValue={store.id + '-back'}>
        {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}</select></label></div>
    {Array.from({ length: rows }, (_, i) => <fieldset className="jar-input" key={i}
      data-new-jar={newJarInput === 'prep-quantity-' + i || undefined}>
      <legend>{t('jarNumber', { number: i + 1 })}</legend>
      <div className="form-grid">
        <label>{t('quantity')}<input id={'prep-quantity-' + i} name={'amount' + i} aria-label={t('jarQuantity', { number: i + 1 })}
          inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,9})?" required /></label>
        <label>{t('unit')}<select aria-label={t('jarUnit', { number: i + 1 })} key={chosen.id}
          name={'unit' + i} defaultValue={chosen.unit}>
          {chosen.units.map(unitId => <option key={unitId} value={unitId}>{unit(unitId)}</option>)}</select></label>
      </div>
    </fieldset>)}
    <div className="button-row">
      <button type="button" className="secondary" disabled={rows >= 60 || busy} onClick={() => {
        setRows(rows + 1)
        revealJar('prep-quantity-' + rows)
      }}>
        <Icon name="plus" />{t('addJar')}
      </button>
      {rows > 1 && <button type="button" className="secondary" disabled={busy} onClick={() => setRows(rows - 1)}>{t('removeLast')}</button>}
      <button disabled={busy || jobUnavailable}>{t('saveBatch')}</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </form>
}

function JarAction({ row, store, unit, manager, disabled, submit }: {
  row: StockRow; store: Store; unit: string; manager: boolean; disabled: boolean
  submit: (change: JarChange) => Promise<void>
}) {
  const { t, unit: unitName } = useLocale()
  const label = row.label!
  const expired = label.useBy && label.useBy < store.today && !label.needsReview
  const [mode, setMode] = useState<'dispose' | 'verify' | ''>('')
  const [preparedOn, setPreparedOn] = useState(label.preparedOn ?? '')
  const [useBy, setUseBy] = useState(label.useBy ?? '')
  const hasResolution = label.needsReview && manager
  if (!expired && !hasResolution) return null
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    void submit({
      action: hasResolution ? 'resolve_jar' : 'report_jar',
      requestId: crypto.randomUUID(),
      jarRef: label.jarRef,
      payload: {
        stockId: row.id, reason: values.get('reason'), quantity: mode === 'dispose' ? { value: decimal(values.get('quantity')), unitId: unit } : null,
        disposition: mode === 'dispose' ? 'expired_disposed' : undefined,
        resolution: mode === 'verify' ? 'confirm_dates' : 'dispose',
        preparedOn, useBy,
      },
    })
    setMode('')
  }
  return <>
    <div className="button-row">
      {expired && <button className="secondary" type="button" disabled={disabled} onClick={() => setMode('dispose')}>{t('jarDiscarded')}</button>}
      {hasResolution && <>
        <button className="secondary" type="button" disabled={disabled} onClick={() => setMode('verify')}>{t('verifyLabel')}</button>
        <button className="secondary" type="button" disabled={disabled} onClick={() => setMode('dispose')}>{t('discardJar')}</button></>}
    </div>
    {mode && <form className="stack" onSubmit={save}>
      {mode === 'verify' && <div className="form-grid">
        <DateField label={t('verifiedPrepDate')} value={preparedOn} onChange={setPreparedOn} required />
        <DateField label={t('verifiedUseBy')} value={useBy} onChange={setUseBy} required />
      </div>}
      {mode === 'dispose' && <label>{t('discardedAmount', { unit: unitName(unit) })}<input name="quantity" inputMode="decimal" defaultValue={row.quantity} required /></label>}
      <label>{t('reason')}<input name="reason" defaultValue={expired && mode === 'dispose' ? t('expiredReason') : ''} required maxLength={300} /></label>
      <div className="button-row"><button disabled={disabled}>{t('confirm')}</button><button type="button" className="secondary" onClick={() => setMode('')}>{t('cancel')}</button></div>
    </form>}
  </>
}

export default function PrepPage({ context, inventory, store, refresh }: {
  context: UserContext; inventory: Inventory; store: Store; refresh: () => void
}) {
  const { t, date, amount } = useLocale()
  const jobs = useQuery<Job[]>('read_prep', context.actor.id)
  const [preview, setPreview] = useState<{ jars: Label[]; index: number }>()
  const [message, setMessage] = useState<MessageKey | ''>('')
  const manager = context.actor.role === 'manager'
  const jarChange = useJarChange(context.actor.id, store.id, () => { setMessage('jarSaved'); refresh() })
  const pending = jarChange.pending
  const jars = inventory.stock.filter(row => row.storeId === store.id && row.label && Number(row.quantity) > 0)
  const activeJobs = (jobs.value ?? []).filter(job => !job.completedAt)
  const label = preview?.jars[preview.index]

  return <>
    <div className="page-heading"><div><h1>{t('prep')}</h1><p className="muted">{store.name}</p></div></div>
    {message && <p className="notice" role="status">{t(message)}</p>}
    {pending && <div className="notice">
      <span>{t('jarPending', { ref: pending.jarRef })}</span>
      <button disabled={jarChange.busy} onClick={() => void jarChange.submit(pending)}>{t('retrySend')}</button>
    </div>}
    {jarChange.error && <p className="error" role="alert">{jarChange.error}</p>}
    {jobs.error && <p className="error" role="alert">{jobs.error}</p>}
    {store.id === 'norcross' && <>
      {jobs.loading && <p className="muted" role="status">{t('loadingPrep')}</p>}
      {activeJobs.length > 0 && <section className="panel task-list">
        <h2>{t('upcomingPrep')}</h2>
        {activeJobs.map(job => <div className="task-row" key={job.id}>
          <div><strong>{job.itemName}</strong><small>{job.assignedTo}</small></div>
          <span className="amount">{t('plannedPrep', { amount: amount(job.plannedQuantity, job.unit) })}</span>
        </div>)}
      </section>}
      {manager && <Assignment context={context} inventory={inventory} done={() => { jobs.reload(); setMessage('assigned') }} />}
      {(manager || jobs.value) && <BatchForm key={manager ? 'manager' : activeJobs.map(job => job.id).join(':')}
        manager={manager} jobs={activeJobs} store={store} inventory={inventory}
        done={jars => { setPreview({ jars, index: 0 }); setMessage('batchSaved'); jobs.reload(); refresh() }} />}
    </>}
    {store.id !== 'norcross' && <div className="notice">
      <span>{t('prepAtNorcross')}</span>
      {context.actor.stores.includes('norcross') && <a className="button secondary" data-app-link href={appRoute('prep', { store: 'norcross' })}>{t('goNorcross')}</a>}
    </div>}
    <section className="stack"><h2>{t('storeJars', { store: store.name })}</h2>
      {jars.length === 0 && <p className="panel empty-state">{t('noJars')}</p>}
      {jars.map(row => {
        const item = inventory.items.find(value => value.id === row.itemId)
        if (!item || !row.label) return null
        const tag = row.label
        const status = tag.needsReview ? 'notAvailableForUse' : tag.useBy && tag.useBy < store.today ? 'expired' : 'withinDate'
        return <article className="panel" key={row.id}>
          <div className="item-title"><strong>{tag.itemName} · {tag.jarRef}</strong><span className={'status' + (status !== 'withinDate' ? ' status-warn' : '')}>{t(status)}</span></div>
          <p>{amount(row.quantity, item.unit)} · {t('useBy')} {date(tag.useBy)}</p>
          <div className="button-row"><button className="secondary" onClick={() => setPreview({ jars: [tag], index: 0 })}>
            <Icon name="print" />{t('viewLabel')}
          </button></div>
          <JarAction row={row} store={store} unit={item.unit} manager={manager}
            disabled={jarChange.busy || pending !== null} submit={jarChange.submit} />
        </article>
      })}
    </section>
    {label && preview && <JarLabel label={label} close={() => setPreview(undefined)}
      sequence={preview.jars.length > 1 ? {
        index: preview.index, total: preview.jars.length, select: index => setPreview({ ...preview, index }),
      } : undefined} />}
  </>
}

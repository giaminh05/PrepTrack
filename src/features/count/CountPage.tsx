import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Actor, Inventory, Store } from '../../../supabase/functions/_shared/contracts'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import { useMutation, useQuery } from '../../data/useWorkflow'
import { asObservation, initialLines, newLine } from './countContract'
import type { DraftLine } from './countContract'
import { loadDraft, saveDraft } from './draftStore'
import type { CountDraft } from './draftStore'

type Review = {
  id: string; stockId: string | null; item: string; unit: string; quantity: string | null; reason: string
  stockRevision: number; requiresDates: boolean
}
type CountReport = {
  id: string; storeId: string; actorName: string; businessDate: string; submittedAt: string
  posted: number; uncounted: number; review: Review[]
}
type CountResult = { id: string; posted: number; uncounted: number; review: number }

function Recount({ line, reload }: { line: Review; reload: () => void }) {
  const { t, unit } = useLocale()
  const { post, busy, error } = useMutation()
  const [observation, setObservation] = useState({ value: '', basisRevision: line.stockRevision, observedAt: '' })
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const result = await post('reconcile_count', {
      lineId: line.id, finalQuantity: { value: observation.value.trim().replace(',', '.'), unitId: line.unit },
      basisRevision: observation.basisRevision, observedAt: observation.observedAt,
      preparedOn: data.get('made'), useBy: data.get('expiry'), reason: data.get('reason'),
    })
    if (result) reload()
  }
  const datesRequired = line.requiresDates && Number(observation.value.replace(',', '.')) > 0
  return <form onSubmit={submit} className="inline-form">
    <label>{t('recount', { unit: unit(line.unit) })}<input name="quantity" inputMode="decimal" required value={observation.value}
      onChange={event => setObservation({
        value: event.target.value, basisRevision: line.stockRevision, observedAt: new Date().toISOString(),
      })} /></label>
    {datesRequired && <>
      <label>{t('madeOnLabel')}<input name="made" type="date" required /></label>
      <label>{t('expiryOnLabel')}<input name="expiry" type="date" required /></label>
    </>}
    <label>{t('reason')}<input name="reason" required maxLength={300} /></label>
    <button disabled={busy || !observation.observedAt}>{t('saveRecount')}</button>
    {error && <><p className="error" role="alert">{error}</p>
      <button className="secondary" type="button" onClick={() => {
        setObservation({ value: '', basisRevision: line.stockRevision, observedAt: '' })
        reload()
      }}>{t('reloadStock')}</button></>}
  </form>
}

export default function CountPage({ actor, inventory, store, refresh }: {
  actor: Actor; inventory: Inventory; store: Store; refresh: () => void
}) {
  const { t, date, time, unit, area: areaName, category: categoryName, record } = useLocale()
  const key = [actor.id, store.id].join(':')
  const [editing, setDraft] = useState<CountDraft>()
  const [loaded, setLoaded] = useState(false)
  const [saved, setSaved] = useState<MessageKey | ''>('')
  const [message, setMessage] = useState<MessageKey | ''>('')
  const [filter, setFilter] = useState('')
  const [areaFilter, setAreaFilter] = useState('')
  const { post, busy, error } = useMutation()
  const history = useQuery<CountReport[]>('read_counts', key)
  const initial = useMemo(() => ({
    id: crypto.randomUUID(), businessDate: store.today, lines: initialLines(inventory, store),
  }), [inventory, store])
  const draft = editing ?? initial
  const areas = inventory.areas.filter(area => area.storeId === store.id)

  useEffect(() => {
    let current = true
    void loadDraft(key).then(value => {
      if (current) {
        setDraft(value)
        if (value) setSaved('draftSaved')
      }
    }).catch(() => {
      if (current) setSaved('draftFailed')
    }).finally(() => {
      if (current) setLoaded(true)
    })
    return () => { current = false }
  }, [key])

  function setLines(lines: DraftLine[]) {
    const next = { id: crypto.randomUUID(), businessDate: draft.businessDate, lines }
    setDraft(next)
    setMessage('')
    void saveDraft(key, next).then(() => setSaved('draftSaved'))
      .catch(() => setSaved('draftFailed'))
  }
  function edit(line: DraftLine, patch: Partial<DraftLine>) {
    setLines(draft.lines.map(row => row.key === line.key
      ? { ...row, ...patch, observedAt: new Date().toISOString() } : row))
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = await post<CountResult>('submit_count', {
      storeId: store.id, businessDate: draft.businessDate, lines: draft.lines.map(asObservation),
    }, draft.id)
    if (result) {
      setSaved('')
      void saveDraft(key, null).catch(() => setSaved('draftReset'))
      setMessage(result.status === 'needs_review' ? 'countReview' : 'countSaved')
      history.reload()
      refresh()
    }
  }

  if (!loaded) return <p role="status">{t('countOpening')}</p>
  const recorded = draft.lines.filter(line => line.quantity.trim() || line.needsReview).length
  const itemById = new Map(inventory.items.map(item => [item.id, item]))
  const visible = draft.lines.filter(line => (!areaFilter || line.areaId === areaFilter)
    && (itemById.get(line.itemId)?.name.toLowerCase().includes(filter.toLowerCase()) ?? false))
  return <>
    <div className="page-heading"><div><h1>{t('count')}</h1><p className="muted">{store.name} · {date(draft.businessDate)}</p></div></div>
    <div className="filters"><label>{t('search')}<input value={filter} placeholder={t('itemName')} onChange={event => setFilter(event.target.value)} /></label>
      <label>{t('location')}<select value={areaFilter} onChange={event => setAreaFilter(event.target.value)}>
        <option value="">{t('locations')}</option>{areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}
      </select></label>
    </div>
    {message ? <div className="notice" role="status">{t(message)}<button onClick={() => {
      setDraft(undefined)
      setMessage('')
    }}>{t('newCount')}</button></div> : <form onSubmit={submit} className="stack">
      {Array.from(new Set(visible.map(line => itemById.get(line.itemId)?.category))).map(category =>
        <section className="panel" key={category}><h2>{categoryName(category ?? '')}</h2>
          {visible.filter(line => itemById.get(line.itemId)?.category === category).map(line => {
            const item = itemById.get(line.itemId)!
            return <fieldset key={line.key} className="count-row">
              <legend>{item.name} {line.jarRef && <span className="muted">· {line.jarRef}</span>}</legend>
              <div className="form-grid">
                <label>{t('location')}<select value={line.areaId} disabled={Boolean(line.stockId) || busy} onChange={event => edit(line, { areaId: event.target.value })}>
                  {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}
                </select></label>
                <label>{t('quantity')}<input aria-label={t('itemQuantity', { item: item.name })} inputMode="decimal" value={line.quantity} placeholder={t('uncounted')}
                  disabled={busy} pattern="[0-9]+([.,][0-9]{1,9})?" onChange={event => edit(line, { quantity: event.target.value })} /></label>
                <label>{t('unit')}<select value={line.unitId} disabled={busy} onChange={event => edit(line, { unitId: event.target.value })}>
                  {item.units.map(unitId => <option key={unitId} value={unitId}>{unit(unitId)}</option>)}
                </select></label>
              </div>
              {item.prep && line.jarId && <small>{t('useBy')} {date(line.useBy || null)}</small>}
              {item.prep && !line.jarId && Number(line.quantity.replace(',', '.')) > 0 && <div className="form-grid">
                <label>{t('preparedOn')}<input type="date" value={line.preparedOn} onChange={event => edit(line, { preparedOn: event.target.value })} /></label>
                <label>{t('useBy')}<input type="date" value={line.useBy} onChange={event => edit(line, { useBy: event.target.value })} /></label>
              </div>}
              <div className="button-row">
                <button type="button" className="secondary" disabled={busy} aria-label={t('recordZeroFor', { item: item.name })}
                  onClick={() => edit(line, { quantity: '0', needsReview: false })}>{t('recordZero')}</button>
                {item.prep && <button type="button" className="secondary" disabled={busy}
                  onClick={() => setLines([...draft.lines, newLine(item.id, line.areaId, item.unit)])}>{t('addJar')}</button>}
                <label className="check"><input type="checkbox" checked={line.needsReview} disabled={busy}
                  onChange={event => edit(line, { needsReview: event.target.checked })} />{t('needsReview')}</label>
                {!line.stockId && draft.lines.filter(row => row.itemId === item.id).length > 1
                  && <button type="button" className="secondary" disabled={busy} onClick={() => setLines(draft.lines.filter(row => row.key !== line.key))}>{t('removeLine')}</button>}
              </div>
            </fieldset>
          })}
        </section>)}
      <div className="panel submit-bar">
        <span><strong>{t('countedLines', { done: recorded, total: draft.lines.length })}</strong><br /><small>{saved && t(saved)}</small></span>
        <button disabled={busy || recorded === 0}>{t(busy ? 'countSending' : 'sendCount')}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>}
    <section className="stack"><h2>{t('countHistory')}</h2>
      {history.error && <p className="error" role="alert">{history.error}</p>}
      {(history.value ?? []).filter(report => report.storeId === store.id).map(report => <article className="panel" key={report.id}>
        <strong>{date(report.businessDate)} · {report.actorName}</strong>
        <small>{t('reportTally', { posted: report.posted, uncounted: report.uncounted })} · {time(report.submittedAt)}</small>
        {report.review.map(line => <div key={line.id} className="stack">
          <p>{line.item} · {record(line.reason)}</p>
          {actor.role === 'manager' && line.stockId && <Recount key={line.stockRevision} line={line}
            reload={() => { history.reload(); refresh() }} />}
        </div>)}
      </article>)}
      {history.value?.find(report => report.storeId === store.id) === undefined && <p className="muted">{t('noReports')}</p>}
    </section>
  </>
}

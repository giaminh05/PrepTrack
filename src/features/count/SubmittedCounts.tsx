import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Actor, Quantity, Store } from '../../../supabase/functions/_shared/contracts'
import DateField from '../../components/DateField'
import Icon from '../../components/Icon'
import Modal from '../../components/Modal'
import { useMutation, useQuery } from '../../data/useWorkflow'
import { useLocale } from '../../locale'

type Review = { id: string; stockId: string | null; unit: string; reason: string | null; stockRevision: number; requiresDates: boolean }
type Report = {
  id: string; storeId: string; actorName: string; businessDate: string; submittedAt: string
  counted: number; uncounted: number; review: Review[]
}
type ReportLine = {
  id: string; item: string; area: string; jarRef: string | null; quantity: Quantity | null; unit?: string | null
  preparedOn: string | null; useBy: string | null
}

function Recount({ line, reload }: { line: Review; reload: () => void }) {
  const { t, unit } = useLocale()
  const { post, busy, error } = useMutation()
  const [observation, setObservation] = useState({ value: '', basisRevision: line.stockRevision, observedAt: '' })
  const [preparedOn, setPreparedOn] = useState('')
  const [useBy, setUseBy] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const result = await post('reconcile_count', {
      lineId: line.id, finalQuantity: { value: observation.value.trim().replace(',', '.'), unitId: line.unit },
      basisRevision: observation.basisRevision, observedAt: observation.observedAt,
      preparedOn, useBy, reason: data.get('reason'),
    })
    if (result) reload()
  }
  const datesRequired = line.requiresDates && Number(observation.value.replace(',', '.')) > 0
  return <form onSubmit={submit} className="stack">
    <label>{t('recount', { unit: unit(line.unit) })}<input name="quantity" inputMode="decimal" required value={observation.value}
      onChange={event => setObservation({
        value: event.target.value, basisRevision: line.stockRevision, observedAt: new Date().toISOString(),
      })} /></label>
    {datesRequired && <div className="form-grid">
      <DateField label={t('madeOnLabel')} value={preparedOn} onChange={setPreparedOn} required />
      <DateField label={t('expiryOnLabel')} value={useBy} onChange={setUseBy} required />
    </div>}
    <label>{t('reason')}<input name="reason" required maxLength={300} /></label>
    <button disabled={busy || !observation.observedAt}>{t('saveRecount')}</button>
    {error && <><p className="error" role="alert">{error}</p>
      <button className="secondary" type="button" onClick={() => {
        setObservation({ value: '', basisRevision: line.stockRevision, observedAt: '' })
        reload()
      }}>{t('reloadStock')}</button></>}
  </form>
}

function ReportDetail({ report, store, manager, close, reload }: {
  report: Report; store: Store; manager: boolean; close: () => void; reload: () => void
}) {
  const { t, date, time, amount, unit, area, record } = useLocale()
  const payload = useMemo(() => ({ countId: report.id }), [report.id])
  const lines = useQuery<ReportLine[]>('read_count', report.id, payload)
  const [counted, setCounted] = useState(report.counted > 0)
  const scrollArea = useRef<HTMLDivElement>(null)
  const shown = lines.value?.filter(line => Boolean(line.quantity) === counted)
  const reviews = new Map(report.review.map(entry => [entry.id, entry]))

  useEffect(() => { if (scrollArea.current) scrollArea.current.scrollTop = 0 }, [counted])

  return <Modal title={t('countDetails')} close={close} className="count-report-dialog">
    <div className="report-meta">
      <strong>{store.name} · {date(report.businessDate)}</strong>
      <small>{report.actorName} · {time(report.submittedAt)}</small>
      <div className="segments report-segments" role="group" aria-label={t('countDetails')}>
        <button type="button" aria-pressed={counted} onClick={() => setCounted(true)}>
          {t('counted')} <span>{report.counted}</span>
        </button>
        <button type="button" aria-pressed={!counted} onClick={() => setCounted(false)}>
          {t('uncounted')} <span>{report.uncounted}</span>
        </button>
      </div>
    </div>
    <div className="dialog-scroll report-scroll" ref={scrollArea} tabIndex={0} aria-label={t(counted ? 'counted' : 'uncounted')}>
      {lines.loading && <p className="muted" role="status">{t('loadingCountDetails')}</p>}
      {lines.error && <div className="stack"><p className="error" role="alert">{lines.error}</p>
        <button type="button" className="secondary" onClick={lines.reload}>{t('retry')}</button></div>}
      {shown?.length === 0 && <p className="muted">{t(counted ? 'noCountedLines' : 'allLinesCounted')}</p>}
      {shown && shown.length > 0 && <ul className="report-lines">
        {shown.map(line => {
          const review = reviews.get(line.id)
          return <li key={line.id}>
            <div className="report-line-main">
              <strong>{line.item}{line.jarRef && <small> · {line.jarRef}</small>}</strong>
              {line.quantity ? <span className="report-line-amount">{amount(line.quantity.value, line.quantity.unitId)}</span>
                : line.unit && <small>{unit(line.unit)}</small>}
            </div>
            <small>{area(line.area)}{line.preparedOn && ' · ' + t('preparedOn') + ' ' + date(line.preparedOn)}
              {line.useBy && ' · ' + t('useBy') + ' ' + date(line.useBy)}</small>
            {review && <small className="report-exception">{review.reason ? record(review.reason) : t('stockChanged')}</small>}
            {review?.stockId && manager && <details className="report-recount">
              <summary>{t('reconcileStock')}</summary>
              <Recount key={review.stockRevision} line={review} reload={() => { lines.reload(); reload() }} />
            </details>}
          </li>
        })}
      </ul>}
    </div>
  </Modal>
}

export default function SubmittedCounts({ actor, store, refresh }: { actor: Actor; store: Store; refresh: () => void }) {
  const { t, date, time } = useLocale()
  const history = useQuery<Report[]>('read_counts', actor.id)
  const [selected, setSelected] = useState<string>()
  const reports = (history.value ?? []).filter(report => report.storeId === store.id)
    .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt))
  const report = reports.find(entry => entry.id === selected)

  return <section className="stack" aria-label={t('countHistory')}>
    {history.loading && <p className="muted" role="status">{t('loadingCounts')}</p>}
    {history.error && <div className="stack"><p className="error" role="alert">{history.error}</p>
      <button type="button" className="secondary" onClick={history.reload}>{t('retry')}</button></div>}
    {reports.length > 0 && <div className="panel report-list">
      {reports.map(entry => <button className="report-button" type="button" key={entry.id} aria-haspopup="dialog"
        onClick={() => setSelected(entry.id)}>
        <span>
          <strong>{date(entry.businessDate)} · {entry.actorName}</strong>
          <small>{t('reportTally', { counted: entry.counted, uncounted: entry.uncounted })} · {time(entry.submittedAt)}</small>
        </span>
        <Icon name="right" />
      </button>)}
    </div>}
    {history.value && reports.length === 0 && <p className="panel empty-state">{t('noReports')}</p>}
    {report && <ReportDetail key={report.id} report={report} store={store} manager={actor.role === 'manager'}
      close={() => setSelected(undefined)} reload={() => { history.reload(); refresh() }} />}
  </section>
}

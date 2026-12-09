import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Actor, Area, Inventory, Item, Store } from '../../../supabase/functions/_shared/contracts'
import { useLocale } from '../../locale'
import Icon from '../../components/Icon'
import type { MessageKey } from '../../messages'
import { useMutation, useQuery } from '../../data/useWorkflow'
import { asObservation, countQuantityPattern, initialLines, newLine, validCountQuantity } from './countContract'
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
const isRecorded = (line: DraftLine) => line.quantity.trim() ? validCountQuantity(line.quantity) : line.needsReview

function CountLine({ line, item, areas, busy, invalid, edit, addJar, remove, focus }: {
  line: DraftLine; item: Item; areas: Area[]; busy: boolean; invalid: boolean
  edit: (patch: Partial<DraftLine>) => void
  addJar: () => void
  remove?: () => void
  focus: (active: boolean) => void
}) {
  const { t, date, unit, area: areaName } = useLocale()
  const location = areas.find(area => area.id === line.areaId)
  const inputId = 'count-quantity-' + line.key
  return <fieldset className="count-line" onFocusCapture={() => focus(true)} onBlurCapture={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) focus(false)
  }}>
    <legend>{item.name}{line.jarRef && <small> · {line.jarRef}</small>}</legend>
    <div className="count-line-meta">
      {location && <small><Icon name="pin" />{areaName(location.name)}</small>}
      {item.prep && line.jarId && <small>{t('useBy')} {date(line.useBy || null)}</small>}
      {line.needsReview && <small className="status status-warn">{t('needsReview')}</small>}
    </div>
    <div className="count-inputs">
      <label>{t('quantity')}<input id={inputId} aria-label={t('itemQuantity', { item: item.name })}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? inputId + '-help' : undefined}
        inputMode="decimal" enterKeyHint="done" value={line.quantity} placeholder="—" disabled={busy} pattern={countQuantityPattern}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
        onChange={event => edit({ quantity: event.target.value })} /></label>
      {item.units.length > 1 ? <label>{t('unit')}<select value={line.unitId} disabled={busy}
        onChange={event => edit({ unitId: event.target.value })}>
        {item.units.map(unitId => <option key={unitId} value={unitId}>{unit(unitId)}</option>)}
      </select></label> : <span className="count-unit">{unit(line.unitId)}</span>}
      <button type="button" className="secondary record-zero" disabled={busy} aria-label={t('recordZeroFor', { item: item.name })}
        onClick={() => edit({ quantity: '0', needsReview: false })}>{t('recordZero')}</button>
    </div>
    {invalid && <small id={inputId + '-help'} className="error" role="alert">{t('countQuantityFormat')}</small>}
    {item.prep && !line.jarId && Number(line.quantity.replace(',', '.')) > 0 && <div className="form-grid count-dates">
      <label>{t('preparedOn')}<input type="date" value={line.preparedOn} onChange={event => edit({ preparedOn: event.target.value })} /></label>
      <label>{t('useBy')}<input type="date" value={line.useBy} onChange={event => edit({ useBy: event.target.value })} /></label>
    </div>}
    <div className="count-line-actions">
      {item.prep && <button type="button" className="text-button" disabled={busy} onClick={addJar}>
        <Icon name="plus" />{t('addJar')}
      </button>}
      <details className="count-options">
        <summary><Icon name="chevron" />{t('countItemOptions')}</summary>
        <div className="stack">
          {!line.stockId && <label>{t('location')}<select value={line.areaId} disabled={busy}
            onChange={event => edit({ areaId: event.target.value })}>
            {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}
          </select></label>}
          <label className="check"><input type="checkbox" checked={line.needsReview} disabled={busy}
            onChange={event => edit({ needsReview: event.target.checked })} />{t('needsReview')}</label>
          {remove && <button type="button" className="secondary" disabled={busy} onClick={remove}>{t('removeLine')}</button>}
        </div>
      </details>
    </div>
  </fieldset>
}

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

export default function CountPage({ actor, inventory, store, refresh, storeSelector, initialFilter }: {
  actor: Actor; inventory: Inventory; store: Store; refresh: () => void; storeSelector: ReactNode; initialFilter: string
}) {
  const { t, date, time, area: areaName, category: categoryName, record } = useLocale()
  const key = [actor.id, store.id].join(':')
  const [editing, setDraft] = useState<CountDraft>()
  const [loaded, setLoaded] = useState(false)
  const [saved, setSaved] = useState<MessageKey | ''>('')
  const [message, setMessage] = useState<MessageKey | ''>('')
  const [filter, setFilter] = useState(initialFilter)
  const [areaFilter, setAreaFilter] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [expandedCategory, selectCategory] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [onlyRemaining, setOnlyRemaining] = useState(false)
  const [focusedLine, setFocusedLine] = useState<string | null>(null)
  const [invalidLine, setInvalidLine] = useState<string | null>(null)
  const { post, busy, error } = useMutation()
  const history = useQuery<CountReport[]>('read_counts', key)
  const initial = useMemo(() => ({
    id: crypto.randomUUID(), businessDate: store.today, lines: initialLines(inventory, store),
  }), [inventory, store])
  const draft = editing ?? initial
  const areas = inventory.areas.filter(area => area.storeId === store.id)
  const itemById = new Map(inventory.items.map(item => [item.id, item]))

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

  useEffect(() => {
    if (invalidLine) document.getElementById('count-quantity-' + invalidLine)?.focus()
  }, [invalidLine])

  function setLines(lines: DraftLine[]) {
    const next = { id: crypto.randomUUID(), businessDate: draft.businessDate, lines }
    setDraft(next)
    setMessage('')
    void saveDraft(key, next).then(() => setSaved('draftSaved'))
      .catch(() => setSaved('draftFailed'))
  }
  function edit(line: DraftLine, patch: Partial<DraftLine>) {
    if (invalidLine === line.key && patch.quantity !== undefined) setInvalidLine(null)
    setLines(draft.lines.map(row => row.key === line.key
      ? { ...row, ...patch, observedAt: new Date().toISOString() } : row))
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invalid = draft.lines.find(line => line.quantity.trim() && !validCountQuantity(line.quantity))
    if (invalid) {
      setFilter('')
      setAreaFilter('')
      setOnlyRemaining(false)
      selectCategory(itemById.get(invalid.itemId)?.category ?? null)
      setInvalidLine(invalid.key)
      return
    }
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

  if (!loaded) return <p className="panel" role="status">{t('countOpening')}</p>

  const recorded = draft.lines.filter(isRecorded).length
  const hasEntries = draft.lines.some(line => line.quantity.trim() || line.needsReview)
  const query = filter.trim().toLocaleLowerCase()
  const groups = new Map<string, { line: DraftLine; item: Item }[]>()
  const itemLineCounts = new Map<string, number>()
  for (const line of draft.lines) {
    itemLineCounts.set(line.itemId, (itemLineCounts.get(line.itemId) ?? 0) + 1)
    const item = itemById.get(line.itemId)
    if (!item || (areaFilter && line.areaId !== areaFilter) || !item.name.toLocaleLowerCase().includes(query)
      || (onlyRemaining && line.key !== focusedLine && isRecorded(line))) continue
    const group = groups.get(item.category) ?? []
    group.push({ line, item })
    groups.set(item.category, group)
  }
  const firstCategory = groups.keys().next().value
  const reports = history.value?.filter(report => report.storeId === store.id) ?? []
  const reviewLines = reports.reduce((total, report) => total + report.review.length, 0)

  return <>
    <div className="page-heading count-heading">
      <div><h1>{t('count')}</h1><p className="muted">{date(draft.businessDate)}</p></div>
      {storeSelector}
    </div>
    <div className="count-view-switch">
      <div className="segments" role="group" aria-label={t('count')}>
        <button type="button" aria-pressed={!showHistory} onClick={() => setShowHistory(false)}>{t('countEntry')}</button>
        <button type="button" aria-pressed={showHistory} onClick={() => setShowHistory(true)}>
          <Icon name="history" />{t('countHistory')}
        </button>
      </div>
      {reviewLines > 0 && !showHistory && <button type="button" className="filter-toggle" onClick={() => setShowHistory(true)}>
        <Icon name="warning" />{t('pendingReviewLines', { number: reviewLines })}
      </button>}
    </div>

    {showHistory ? <section className="stack" aria-label={t('countHistory')}>
      {history.loading && <p className="muted" role="status">{t('loadingCounts')}</p>}
      {history.error && <p className="error" role="alert">{history.error}</p>}
      {reports.map(report => <article className="panel report-card" key={report.id}>
        <div className="item-title"><strong>{date(report.businessDate)} · {report.actorName}</strong>
          {report.review.length > 0 && <span className="status status-warn">{t('pendingReviewLines', { number: report.review.length })}</span>}
        </div>
        <small>{t('reportTally', { posted: report.posted, uncounted: report.uncounted })} · {time(report.submittedAt)}</small>
        {report.review.map(line => <div key={line.id} className="stack">
          <p>{line.item} · {record(line.reason)}</p>
          {actor.role === 'manager' && line.stockId && <Recount key={line.stockRevision} line={line}
            reload={() => { history.reload(); refresh() }} />}
        </div>)}
      </article>)}
      {history.value && reports.length === 0 && <p className="panel empty-state">{t('noReports')}</p>}
    </section> : message ? <div className="notice count-confirmation" role="status">
      <Icon name="check" /><span>{t(message)}</span><button type="button" onClick={() => {
        setDraft(undefined)
        setMessage('')
      }}>{t('newCount')}</button>
    </div> : <>
      <div className="panel count-toolbar">
        <label className="search-field"><Icon name="search" />
          <input type="search" aria-label={t('search')} value={filter} placeholder={t('search')}
            onChange={event => setFilter(event.target.value)} />
        </label>
        <button type="button" className="filter-toggle count-filter-trigger" aria-expanded={showFilters}
          aria-controls="count-filters" onClick={() => setShowFilters(!showFilters)}>
          <Icon name="filter" />{areaFilter || onlyRemaining ? t('filtersActive') : t('filters')}
        </button>
        <div id="count-filters" className={'count-filters' + (showFilters ? '' : ' count-filters-collapsed')}>
          <label><span>{t('location')}</span><select value={areaFilter} onChange={event => setAreaFilter(event.target.value)}>
            <option value="">{t('locations')}</option>
            {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}
          </select></label>
          <button type="button" className="filter-toggle" aria-pressed={onlyRemaining}
            onClick={() => setOnlyRemaining(!onlyRemaining)}>{t('countOnlyRemaining')}</button>
        </div>
      </div>
      <form onSubmit={submit} className="stack count-form" noValidate>
      {Array.from(groups, ([category, rows], index) => {
        const open = Boolean(query) || category === (expandedCategory ?? firstCategory)
        const sectionId = 'count-category-' + index
        const summary = t('countedLines', { done: rows.filter(({ line }) => isRecorded(line)).length, total: rows.length })
        return <section className="count-group" key={category}>
          <h2>{query
            ? <span className="count-group-title"><span>{categoryName(category)}</span><small>{summary}</small></span>
            : <button type="button" className="count-group-title" aria-expanded={open} aria-controls={sectionId}
              onClick={() => selectCategory(open ? '' : category)}>
              <span>{categoryName(category)}</span><small>{summary}</small><Icon name="chevron" />
            </button>}
          </h2>
          <div id={sectionId} className="count-lines" hidden={!open}>
            {open && rows.map(({ line, item }) => <CountLine key={line.key} line={line} item={item} areas={areas}
              busy={busy} invalid={invalidLine === line.key}
              focus={active => setFocusedLine(active ? line.key : null)}
              edit={patch => edit(line, patch)}
              addJar={() => setLines(draft.lines.flatMap(row => row.key === line.key
                ? [row, newLine(item.id, line.areaId, item.unit)] : [row]))}
              remove={!line.stockId && (itemLineCounts.get(item.id) ?? 0) > 1
                ? () => setLines(draft.lines.filter(row => row.key !== line.key)) : undefined} />)}
          </div>
        </section>
      })}
      {groups.size === 0 && <p className="panel empty-state">{t('noCountMatches')}</p>}
      <div className={'submit-dock' + (hasEntries ? '' : ' submit-dock-empty')}>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="panel submit-bar">
          <div className="count-progress">
            <strong>{t('countedLines', { done: recorded, total: draft.lines.length })}</strong>
            <progress aria-label={t('countProgress')} max={Math.max(draft.lines.length, 1)} value={recorded} />
            {saved && <small role="status">{t(saved)}</small>}
          </div>
          <button disabled={busy || !hasEntries}>{t(busy ? 'countSending' : 'sendCount')}</button>
        </div>
      </div>
      </form>
    </>}
  </>
}

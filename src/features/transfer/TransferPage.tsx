import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Inventory, JarLabel as Label, UserContext } from '../../../supabase/functions/_shared/contracts'
import { toFixedUnits } from '../../data/values'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import { useMutation, useQuery } from '../../data/useWorkflow'
import Icon from '../../components/Icon'
import PageHeading from '../../components/PageHeading'
import PinDialog from '../../components/PinDialog'
import JarLabel from '../prep/JarLabel'

type TripLine = {
  id: string; stockId: string; itemName: string; unit: string; plannedQuantity: string
  actualQuantity: string | null; sourceQuantity: string | null; sourceRevision: number | null
  sourceJarRef?: string | null
  label: (Pick<Label, 'id' | 'useBy'> & Partial<Pick<Label, 'jarRef'>>) | null
  destinationLabel: Label | null; destinationArea: string
}
type Trip = {
  id: string; state: 'open' | 'delivered' | 'needs_review' | 'cancelled'; courierId: string
  courierName: string; createdAt: string; deliveredAt: string | null; resolution: string | null; lines: TripLine[]
}
const labels = { open: 'waitingDelivery', delivered: 'delivered', needs_review: 'reviewDelivery', cancelled: 'cancelled' } as const
const numberInput = (value: FormDataEntryValue | null) => String(value ?? '').trim().replace(',', '.')

function tripLineName(line: TripLine) {
  const reference = line.sourceJarRef ?? line.label?.jarRef
  return reference ? line.itemName + ' · ' + reference : line.itemName
}

function CreateTrip({ context, inventory, done }: { context: UserContext; inventory: Inventory; done: () => void }) {
  const { t } = useLocale()
  const candidates = inventory.stock.filter(row => row.storeId === 'norcross' && toFixedUnits(row.usable) > toFixedUnits(row.reserved))
  const [rows, setRows] = useState(1)
  const { post, busy, error } = useMutation()
  const areas = inventory.areas.filter(area => area.storeId === 'duluth')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const result = await post('create_trip', { courierId: data.get('courier'), lines: Array.from({ length: rows }, (_, i) => {
      const stockId = data.get('stock' + i)
      const row = candidates.find(candidate => candidate.id === stockId)
      const item = inventory.items.find(item => item.id === row?.itemId)
      return { stockId, destinationAreaId: data.get('area' + i),
        quantity: { value: numberInput(data.get('amount' + i)), unitId: item?.unit } }
    }) })
    if (result) { form.reset(); setRows(1); done() }
  }
  return <details className="panel"><summary><Icon name="plus" />{t('newTrip')}<Icon name="chevron" className="icon summary-tail" /></summary>
    {candidates.length && context.staff.length ? <form className="stack" onSubmit={submit}>
      <label>{t('courier')}<select name="courier" required>
        {context.staff.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
      {Array.from({ length: rows }, (_, i) => <fieldset className="count-row" key={i}>
        <legend>{t('tripItem', { number: i + 1 })}</legend>
        <TripEntry index={i} candidates={candidates} inventory={inventory} areas={areas} />
      </fieldset>)}
      <div className="button-row">
        <button type="button" className="secondary" disabled={rows >= Math.min(candidates.length, 80)} onClick={() => setRows(rows + 1)}>{t('addItem')}</button>
        {rows > 1 && <button type="button" className="secondary" onClick={() => setRows(rows - 1)}>{t('removeLast')}</button>}
        <button disabled={busy}>{t('saveTrip')}</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </form> : <p className="muted">{t(candidates.length ? 'noCouriers' : 'noSourceStock')}</p>}
  </details>
}

function TripEntry({ index, candidates, inventory, areas }: {
  index: number; candidates: Inventory['stock']; inventory: Inventory; areas: Inventory['areas']
}) {
  const { t, unit, date, area: areaName } = useLocale()
  const [selected, setSelected] = useState(candidates[0]?.id ?? '')
  const row = candidates.find(candidate => candidate.id === selected) ?? candidates[0]
  const chosen = inventory.items.find(item => item.id === row?.itemId)
  return <>
    <label>{t('sourceStock')}<select name={'stock' + index} value={row?.id ?? ''} onChange={event => setSelected(event.target.value)} required>
      {candidates.map(candidate => {
        const item = inventory.items.find(value => value.id === candidate.itemId)
        const area = inventory.areas.find(value => value.id === candidate.areaId)
        return <option key={candidate.id} value={candidate.id}>
          {candidate.label && candidate.label.jarRef + ' · '}{item?.name}{item?.productId && ' · ' + unit(item.unit)} · {areaName(area?.name ?? '')}
        </option>
      })}
    </select></label>
    <div className="form-grid">
      <label>{t('plannedAmount', { unit: unit(chosen?.unit ?? '') })}<input name={'amount' + index} inputMode="decimal" required /></label>
      <label>{t('placeDuluth')}<select name={'area' + index} required>
        {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}</select></label>
    </div>
    {row?.label && <small>{t('useBy')} {date(row.label.useBy)}</small>}
  </>
}

function CourierForm({ trip, actor, done }: { trip: Trip; actor: UserContext['actor']; done: (review: boolean) => void }) {
  const { t, unit } = useLocale()
  const { post, busy, error, clearError } = useMutation(actor.id)
  const [pending, setPending] = useState<Record<string, unknown>>()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const payload = { tripId: trip.id, actualLines: trip.lines.map(line => ({
      lineId: line.id, quantity: { value: numberInput(values.get(line.id)), unitId: line.unit },
    })) }
    clearError()
    if (actor.stationStoreId) setPending(payload)
    else void save(payload)
  }
  async function save(payload: Record<string, unknown>, pin?: string) {
    const result = await post('record_delivery', payload, undefined, pin)
    if (result) { setPending(undefined); done(result.status === 'needs_review') }
  }
  return <><form className="stack courier-form" onSubmit={submit}>
    <p className="muted">{t('deliveryHelp')}</p>
    {trip.lines.map(line => {
      const label = t('actualAmount', { item: tripLineName(line) })
      return <label key={line.id}>{label} ({unit(line.unit)})
        <input aria-label={label} name={line.id} inputMode="decimal" defaultValue={line.plannedQuantity} required />
      </label>
    })}
    <button disabled={busy}><Icon name="check" />{t('delivered')}</button>
    {error && !pending && <p role="alert" className="error">{error}</p>}
  </form>
    {pending && <PinDialog action={t('delivered')} busy={busy} error={error || undefined}
      close={() => { clearError(); setPending(undefined) }} submit={pin => void save(pending, pin)} />}
  </>
}

function CorrectTrip({ trip, reload, done }: { trip: Trip; reload: () => void; done: () => void }) {
  const { t, unit } = useLocale()
  const { post, busy, error } = useMutation()
  const [observations, setObservations] = useState<Record<string, { value: string; basisRevision: number; observedAt: string }>>({})
  const review = trip.state === 'needs_review'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const observedSource = Object.fromEntries(trip.lines.flatMap(line => {
      const observation = observations[line.stockId]
      const value = numberInput(observation?.value ?? null)
      return value ? [[line.stockId, {
        quantity: { value, unitId: line.unit }, basisRevision: observation.basisRevision, observedAt: observation.observedAt,
      }]] : []
    }))
    const result = await post(review ? 'resolve_delivery' : 'cancel_trip', {
      tripId: trip.id, observedSource, reason: values.get('reason'),
    })
    if (result) done()
  }
  return <details className="panel trip-options"><summary>{t(review ? 'reconcileTrip' : 'cancelTrip')}
    <Icon name="chevron" className="icon summary-tail" />
  </summary>
    <form className="stack" onSubmit={submit}>
      {review && trip.lines.filter(line => Number(line.actualQuantity) > 0).map(line =>
        <label key={line.id}>{t('countSource', { item: tripLineName(line), unit: unit(line.unit) })}
          <input inputMode="decimal" placeholder={line.sourceQuantity ?? undefined} value={observations[line.stockId]?.value ?? ''}
            onChange={event => {
              if (line.sourceRevision === null) return
              const observation = { value: event.target.value, basisRevision: line.sourceRevision, observedAt: new Date().toISOString() }
              setObservations(previous => ({ ...previous, [line.stockId]: observation }))
            }} />
        </label>)}
      <label>{t('reason')}<input name="reason" maxLength={300} required /></label>
      <button disabled={busy}>{t(review ? 'finishTripReview' : 'confirmCancel')}</button>
      {error && <p className="error" role="alert">{error}</p>}
      {error && review && <button className="secondary" type="button" onClick={() => {
        setObservations({})
        reload()
      }}>{t('reloadStock')}</button>}
    </form>
  </details>
}

export default function TransferPage({ context, inventory, refresh }: {
  context: UserContext; inventory: Inventory; refresh: () => void
}) {
  const { t, time, date, amount, area } = useLocale()
  const trips = useQuery<Trip[]>('read_trips', context.actor.id)
  const [label, setLabel] = useState<Label | null>(null)
  const [message, setMessage] = useState<MessageKey | ''>('')
  const manager = context.actor.role === 'manager'
  const active = (trips.value ?? []).filter(trip => trip.state === 'open' || trip.state === 'needs_review')
  const closed = (trips.value ?? []).filter(trip => trip.state === 'delivered' || trip.state === 'cancelled')
  function update(value: MessageKey) { setMessage(value); trips.reload(); refresh() }
  function tripCard(trip: Trip) {
    return <article className="panel trip-card" key={trip.id}>
      <div className="item-title"><div><strong>{trip.courierName}</strong><br /><small>{time(trip.deliveredAt ?? trip.createdAt)}</small></div>
        <span className={'status' + (trip.state === 'needs_review' ? ' status-warn' : '')}>{t(labels[trip.state])}</span></div>
      {trip.lines.map(line => <div className="item-row" key={line.id}>
        <div><strong>{tripLineName(line)}</strong><small>{area(line.destinationArea)} {line.label && '· ' + t('useBy') + ' ' + date(line.label.useBy)}</small></div>
        <div className="amount">{line.actualQuantity === null ? amount(line.plannedQuantity, line.unit) :
          t('deliveredAmount', { amount: amount(line.actualQuantity, line.unit) })}
        {line.destinationLabel && line.destinationLabel.id !== line.label?.id &&
          <button className="secondary" onClick={() => setLabel(line.destinationLabel)}>{t('newJarLabel')}</button>}</div>
      </div>)}
      {trip.resolution && <small>{trip.resolution}</small>}
      {trip.state === 'open' && (context.actor.stationStoreId || trip.courierId === context.actor.id) &&
        <CourierForm actor={context.actor} trip={trip} done={review => update(review ? 'tripNeedsReview' : 'tripSaved')} />}
      {manager && ['open','needs_review'].includes(trip.state) && <CorrectTrip trip={trip} reload={trips.reload}
        done={() => update('tripUpdated')} />}
    </article>
  }
  return <>
    <PageHeading title={t('transfer')} detail={<span className="location-pair">Norcross <Icon name="right" /> Duluth</span>} />
    {manager && <CreateTrip context={context} inventory={inventory} done={() => update('tripCreated')} />}
    {message && <p role="status" className="notice">{t(message)}</p>}
    {trips.error && <p role="alert" className="error">{trips.error}</p>}
    <section className="stack">
      <h2>{t('openTrips')}</h2>
      {trips.loading && <p className="muted" role="status">{t('loadingTrips')}</p>}
      {trips.value && active.length === 0 && <p className="panel empty-state">{t('noOpenTrips')}</p>}
      {active.map(tripCard)}
    </section>
    {closed.length > 0 && <details className="panel trip-history" open={active.length === 0 || message === 'tripSaved'}>
      <summary><Icon name="history" />{t('recentTrips')}<Icon name="chevron" className="icon summary-tail" /></summary>
      <div className="stack">{closed.map(tripCard)}</div>
    </details>}
    {label && <JarLabel label={label} close={() => setLabel(null)} />}
  </>
}

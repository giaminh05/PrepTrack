import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Inventory, JarLabel as Label, UserContext } from '../../../supabase/functions/_shared/contracts'
import { labelDate, localTime, quantityLabel, toFixedUnits, unitLabel } from '../../data/values'
import { useMutation, useQuery } from '../../data/useWorkflow'
import JarLabel from '../prep/JarLabel'

type TripLine = {
  id: string; stockId: string; itemName: string; unit: string; plannedQuantity: string
  actualQuantity: string | null; sourceQuantity: string; sourceRevision: number; label: Label | null
  destinationLabel: Label | null; destinationArea: string
}
type Trip = {
  id: string; state: 'open' | 'delivered' | 'needs_review' | 'cancelled'; courierId: string
  courierName: string; createdAt: string; deliveredAt: string | null; resolution: string | null; lines: TripLine[]
}
const labels = { open: 'Chờ giao', delivered: 'Đã giao', needs_review: 'Cần đối chiếu', cancelled: 'Đã hủy' }
const numberInput = (value: FormDataEntryValue | null) => String(value ?? '').trim().replace(',', '.')

function CreateTrip({ context, inventory, done }: { context: UserContext; inventory: Inventory; done: () => void }) {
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
  return <details className="panel"><summary>Tạo phiếu Norcross → Duluth</summary>
    {candidates.length ? <form className="stack" onSubmit={submit}>
      <label>Người giao<select name="courier" required>
        {context.staff.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
      {Array.from({ length: rows }, (_, i) => <fieldset className="count-row" key={i}>
        <legend>Món {i + 1}</legend>
        <TripEntry index={i} candidates={candidates} inventory={inventory} areas={areas} />
      </fieldset>)}
      <div className="button-row">
        <button type="button" className="secondary" disabled={rows >= Math.min(candidates.length, 80)} onClick={() => setRows(rows + 1)}>Thêm món</button>
        {rows > 1 && <button type="button" className="secondary" onClick={() => setRows(rows - 1)}>Bỏ dòng cuối</button>}
        <button disabled={busy}>Lưu phiếu giao</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </form> : <p className="muted">Chưa ghi nhận lượng có thể chuyển ở Norcross.</p>}
  </details>
}

function TripEntry({ index, candidates, inventory, areas }: {
  index: number; candidates: Inventory['stock']; inventory: Inventory; areas: Inventory['areas']
}) {
  const [selected, setSelected] = useState(candidates[0]?.id ?? '')
  const row = candidates.find(candidate => candidate.id === selected) ?? candidates[0]
  const chosen = inventory.items.find(item => item.id === row?.itemId)
  return <>
    <label>Hàng ở Norcross<select name={'stock' + index} value={row?.id ?? ''} onChange={event => setSelected(event.target.value)} required>
      {candidates.map(candidate => {
        const item = inventory.items.find(value => value.id === candidate.itemId)
        const area = inventory.areas.find(value => value.id === candidate.areaId)
        return <option key={candidate.id} value={candidate.id}>{item?.name} · {area?.name} {candidate.label && '· ' + candidate.label.jarRef}</option>
      })}
    </select></label>
    <div className="form-grid">
      <label>Lượng muốn giao ({unitLabel(chosen?.unit ?? '')})<input name={'amount' + index} inputMode="decimal" required /></label>
      <label>Để tại Duluth<select name={'area' + index} required>
        {areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}</select></label>
    </div>
    {row?.label && <small>Hạn dùng {labelDate(row.label.useBy)}</small>}
  </>
}

function CourierForm({ trip, done }: { trip: Trip; done: (review: boolean) => void }) {
  const { post, busy, error } = useMutation()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const result = await post('record_delivery', { tripId: trip.id, actualLines: trip.lines.map(line => ({
      lineId: line.id, quantity: { value: numberInput(values.get(line.id)), unitId: line.unit },
    })) })
    if (result) done(result.status === 'needs_review')
  }
  return <form className="stack" onSubmit={submit}>
    <p className="muted">Ghi lượng đã để lại tại Duluth.</p>
    {trip.lines.map(line => <label key={line.id}>{line.itemName} thực giao ({unitLabel(line.unit)})
      <input aria-label={line.itemName + ' thực giao'} name={line.id} inputMode="decimal" defaultValue={line.plannedQuantity} required />
    </label>)}
    <button disabled={busy}>Đã giao</button>
    {error && <p role="alert" className="error">{error}</p>}
  </form>
}

function CorrectTrip({ trip, reload, done }: { trip: Trip; reload: () => void; done: () => void }) {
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
  return <details className="panel"><summary>{review ? 'Đối chiếu số thực giao' : 'Hủy chuyến'}</summary>
    <form className="stack" onSubmit={submit}>
      {review && trip.lines.filter(line => Number(line.actualQuantity) > 0).map(line =>
        <label key={line.id}>{line.itemName} · lượng còn ở Norcross cộng lượng đã giao ({unitLabel(line.unit)})
          <input inputMode="decimal" placeholder={line.sourceQuantity} value={observations[line.stockId]?.value ?? ''}
            onChange={event => {
              const observation = { value: event.target.value, basisRevision: line.sourceRevision, observedAt: new Date().toISOString() }
              setObservations(previous => ({ ...previous, [line.stockId]: observation }))
            }} />
        </label>)}
      <label>Lý do<input name="reason" maxLength={300} required /></label>
      <button disabled={busy}>{review ? 'Chốt sau đối chiếu' : 'Xác nhận hủy'}</button>
      {error && <p className="error" role="alert">{error}</p>}
      {error && review && <button className="secondary" type="button" onClick={() => {
        setObservations({})
        reload()
      }}>Tải lại số tồn</button>}
    </form>
  </details>
}

export default function TransferPage({ context, inventory, refresh }: {
  context: UserContext; inventory: Inventory; refresh: () => void
}) {
  const trips = useQuery<Trip[]>('read_trips', context.actor.id)
  const [label, setLabel] = useState<Label | null>(null)
  const [message, setMessage] = useState('')
  const manager = context.actor.role === 'manager'
  function update(value: string) { setMessage(value); trips.reload(); refresh() }
  return <>
    <div className="page-heading"><div><h1>Giao hàng</h1><p className="muted">Norcross → Duluth</p></div></div>
    {manager && <CreateTrip context={context} inventory={inventory} done={() => update('Đã tạo phiếu giao.')} />}
    {message && <p role="status" className="notice">{message}</p>}
    {trips.error && <p role="alert" className="error">{trips.error}</p>}
    {trips.value?.length === 0 && <p className="panel">Chưa có phiếu giao.</p>}
    {(trips.value ?? []).map(trip => <article className="panel" key={trip.id}>
      <div className="item-title"><strong>{trip.courierName} · {localTime(trip.createdAt, inventory.stores[0]?.timezone ?? 'UTC')}</strong>
        <span className={'status' + (trip.state === 'needs_review' ? ' status-warn' : '')}>{labels[trip.state]}</span></div>
      {trip.lines.map(line => <div className="item-row" key={line.id}>
        <div><strong>{line.itemName}</strong><small>{line.destinationArea} {line.label && '· Hạn ' + labelDate(line.label.useBy)}</small></div>
        <div className="amount">{line.actualQuantity === null ? quantityLabel(line.plannedQuantity,line.unit) :
          'Thực giao ' + quantityLabel(line.actualQuantity,line.unit)}
        {line.destinationLabel && line.destinationLabel.id !== line.label?.id &&
          <button className="secondary" onClick={() => setLabel(line.destinationLabel)}>Tem hũ mới</button>}</div>
      </div>)}
      {trip.resolution && <small>{trip.resolution}</small>}
      {trip.state === 'open' && trip.courierId === context.actor.id &&
        <CourierForm trip={trip} done={review => update(review ? 'Đã ghi thực giao. Quản lý cần đối chiếu.' : 'Đã lưu giao hàng.')} />}
      {manager && ['open','needs_review'].includes(trip.state) && <CorrectTrip trip={trip} reload={trips.reload}
        done={() => update('Đã cập nhật phiếu giao.')} />}
    </article>)}
    {label && <JarLabel label={label} close={() => setLabel(null)} />}
  </>
}

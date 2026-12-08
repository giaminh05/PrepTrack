import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Actor, Inventory, Store } from '../../../supabase/functions/_shared/contracts'
import { labelDate, localTime, unitLabel } from '../../data/values'
import { useMutation, useQuery } from '../../data/useWorkflow'
import { asObservation, initialLines, newLine } from './countContract'
import type { DraftLine } from './countContract'
import { loadDraft, saveDraft } from './draftStore'

type Draft = { id: string; lines: DraftLine[] }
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
    <label>Đếm lại ({unitLabel(line.unit)})<input name="quantity" inputMode="decimal" required value={observation.value}
      onChange={event => setObservation({
        value: event.target.value, basisRevision: line.stockRevision, observedAt: new Date().toISOString(),
      })} /></label>
    {datesRequired && <>
      <label>Ngày làm trên tem<input name="made" type="date" required /></label>
      <label>Hạn dùng trên tem<input name="expiry" type="date" required /></label>
    </>}
    <label>Lý do<input name="reason" required maxLength={300} /></label>
    <button disabled={busy || !observation.observedAt}>Lưu đối chiếu</button>
    {error && <><p className="error" role="alert">{error}</p>
      <button className="secondary" type="button" onClick={() => {
        setObservation({ value: '', basisRevision: line.stockRevision, observedAt: '' })
        reload()
      }}>Tải lại số tồn</button></>}
  </form>
}

export default function CountPage({ actor, inventory, store, refresh }: {
  actor: Actor; inventory: Inventory; store: Store; refresh: () => void
}) {
  const key = [actor.id, store.id, store.today].join(':')
  const [draft, setDraft] = useState<Draft>()
  const [saved, setSaved] = useState('')
  const [message, setMessage] = useState('')
  const [filter, setFilter] = useState('')
  const [areaFilter, setAreaFilter] = useState('')
  const { post, busy, error } = useMutation()
  const history = useQuery<CountReport[]>('read_counts', key)
  const [initial] = useState(() => ({ id: crypto.randomUUID(), lines: initialLines(inventory, store) }))
  const areas = inventory.areas.filter(area => area.storeId === store.id)

  useEffect(() => {
    let current = true
    void loadDraft<Draft>(key).then(value => {
      if (current) {
        setDraft(value ?? initial)
        if (value) setSaved('Đã lưu bản nháp trên thiết bị')
      }
    }).catch(() => {
      if (current) { setDraft(initial); setSaved('Thiết bị chưa lưu được bản nháp') }
    })
    return () => { current = false }
  }, [initial, key])

  function setLines(lines: DraftLine[]) {
    const next = { id: crypto.randomUUID(), lines }
    setDraft(next)
    setMessage('')
    void saveDraft(key, next).then(() => setSaved('Đã lưu bản nháp trên thiết bị'))
      .catch(() => setSaved('Thiết bị chưa lưu được bản nháp'))
  }
  function edit(line: DraftLine, patch: Partial<DraftLine>) {
    if (!draft) return
    setLines(draft.lines.map(row => row.key === line.key
      ? { ...row, ...patch, observedAt: new Date().toISOString() } : row))
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    const result = await post<CountResult>('submit_count', {
      storeId: store.id, businessDate: store.today, lines: draft.lines.map(asObservation),
    }, draft.id)
    if (result) {
      setSaved('')
      void saveDraft(key, null).catch(() => setSaved('Hãy làm mới bản nháp trước lượt kiểm kê sau'))
      setMessage(result.status === 'needs_review' ? 'Đã gửi phiếu. Có dòng cần đối chiếu.' : 'Đã gửi phiếu kiểm kê.')
      history.reload()
      refresh()
    }
  }

  if (!draft) return <p role="status">Đang mở phiếu kiểm kê…</p>
  const recorded = draft.lines.filter(line => line.quantity.trim() || line.needsReview).length
  const itemById = new Map(inventory.items.map(item => [item.id, item]))
  const visible = draft.lines.filter(line => (!areaFilter || line.areaId === areaFilter)
    && (itemById.get(line.itemId)?.name.toLowerCase().includes(filter.toLowerCase()) ?? false))
  return <>
    <div className="page-heading"><div><h1>Kiểm kê</h1><p className="muted">{store.name} · {labelDate(store.today)}</p></div></div>
    <div className="filters"><label>Tìm món<input value={filter} placeholder="Tên món" onChange={event => setFilter(event.target.value)} /></label>
      <label>Vị trí<select value={areaFilter} onChange={event => setAreaFilter(event.target.value)}>
        <option value="">Tất cả vị trí</option>{areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}
      </select></label>
    </div>
    {message ? <div className="notice" role="status">{message}<button onClick={() => {
      setDraft({ id: crypto.randomUUID(), lines: initialLines(inventory, store) })
      setMessage('')
    }}>Mở phiếu mới</button></div> : <form onSubmit={submit} className="stack">
      {Array.from(new Set(visible.map(line => itemById.get(line.itemId)?.category))).map(category =>
        <section className="panel" key={category}><h2>{category}</h2>
          {visible.filter(line => itemById.get(line.itemId)?.category === category).map(line => {
            const item = itemById.get(line.itemId)!
            return <fieldset key={line.key} className="count-row">
              <legend>{item.name} {line.jarRef && <span className="muted">· {line.jarRef}</span>}</legend>
              <div className="form-grid">
                <label>Vị trí<select value={line.areaId} disabled={Boolean(line.stockId) || busy} onChange={event => edit(line, { areaId: event.target.value })}>
                  {areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}
                </select></label>
                <label>Số lượng<input aria-label={item.name + ' số lượng'} inputMode="decimal" value={line.quantity} placeholder="Chưa đếm"
                  disabled={busy} pattern="[0-9]+([.,][0-9]{1,9})?" onChange={event => edit(line, { quantity: event.target.value })} /></label>
                <label>Đơn vị<select value={line.unitId} disabled={busy} onChange={event => edit(line, { unitId: event.target.value })}>
                  {item.units.map(unit => <option key={unit} value={unit}>{unitLabel(unit)}</option>)}
                </select></label>
              </div>
              {item.prep && line.jarId && <small>Hạn dùng {labelDate(line.useBy || null)}</small>}
              {item.prep && !line.jarId && Number(line.quantity.replace(',', '.')) > 0 && <div className="form-grid">
                <label>Ngày làm<input type="date" value={line.preparedOn} onChange={event => edit(line, { preparedOn: event.target.value })} /></label>
                <label>Hạn dùng<input type="date" value={line.useBy} onChange={event => edit(line, { useBy: event.target.value })} /></label>
              </div>}
              <div className="button-row">
                <button type="button" className="secondary" disabled={busy} aria-label={'Ghi 0 cho ' + item.name}
                  onClick={() => edit(line, { quantity: '0', needsReview: false })}>Ghi 0</button>
                {item.prep && <button type="button" className="secondary" disabled={busy}
                  onClick={() => setLines([...draft.lines, newLine(item.id, line.areaId, item.unit)])}>Thêm hũ</button>}
                <label className="check"><input type="checkbox" checked={line.needsReview} disabled={busy}
                  onChange={event => edit(line, { needsReview: event.target.checked })} />Cần kiểm tra</label>
                {!line.stockId && draft.lines.filter(row => row.itemId === item.id).length > 1
                  && <button type="button" className="secondary" disabled={busy} onClick={() => setLines(draft.lines.filter(row => row.key !== line.key))}>Xóa dòng</button>}
              </div>
            </fieldset>
          })}
        </section>)}
      <div className="panel submit-bar">
        <span><strong>{recorded}/{draft.lines.length} dòng đã ghi</strong><br /><small>{saved}</small></span>
        <button disabled={busy || recorded === 0}>{busy ? 'Đang gửi…' : 'Gửi kiểm kê'}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>}
    <section className="stack"><h2>Phiếu đã gửi</h2>
      {history.error && <p className="error" role="alert">{history.error}</p>}
      {(history.value ?? []).filter(report => report.storeId === store.id).map(report => <article className="panel" key={report.id}>
        <strong>{labelDate(report.businessDate)} · {report.actorName}</strong>
        <small>{report.posted} dòng đã ghi · {report.uncounted} chưa đếm · {localTime(report.submittedAt, store.timezone)}</small>
        {report.review.map(line => <div key={line.id} className="stack">
          <p>{line.item} · {line.reason}</p>
          {actor.role === 'manager' && line.stockId && <Recount key={line.stockRevision} line={line}
            reload={() => { history.reload(); refresh() }} />}
        </div>)}
      </article>)}
      {history.value?.find(report => report.storeId === store.id) === undefined && <p className="muted">Chưa có phiếu cho chi nhánh này.</p>}
    </section>
  </>
}

import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Inventory, JarLabel as Label, StockRow, Store, UserContext } from '../../../supabase/functions/_shared/contracts'
import { labelDate, quantityLabel, unitLabel } from '../../data/values'
import { useMutation, useQuery } from '../../data/useWorkflow'
import JarLabel from './JarLabel'
import { useJarChange, type JarChange } from './useJarChange'

type Job = { id: string; itemId: string; itemName: string; assignedTo: string; plannedQuantity: string; unit: string; completedAt: string | null }
const decimal = (value: FormDataEntryValue | null) => String(value ?? '').trim().replace(',', '.')

function Assignment({ context, inventory, done }: { context: UserContext; inventory: Inventory; done: () => void }) {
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
    <summary>Phân công chuẩn bị</summary>
    <form className="stack" onSubmit={submit}>
      <label>Món cần làm<select value={selected} onChange={event => setSelected(event.target.value)}>
        {items.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
      <label>Người phụ trách<select name="staff" required>
        {context.staff.filter(member => member.stores.includes('norcross')).map(member =>
          <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
      <label>Lượng cần làm ({unitLabel(item.unit)})<input name="quantity" inputMode="decimal" required /></label>
      <button disabled={busy}>Giao việc</button>{error && <p className="error" role="alert">{error}</p>}
    </form>
  </details>
}

function BatchForm({ inventory, store, jobs, manager, done }: {
  inventory: Inventory; store: Store; jobs: Job[]; manager: boolean; done: (labels: Label[]) => void
}) {
  const items = inventory.items.filter(item => item.prep)
  const [jobId, setJobId] = useState(manager ? '' : jobs[0]?.id ?? '')
  const [itemId, setItemId] = useState(items[0]?.id ?? '')
  const [rows, setRows] = useState(1)
  const job = jobs.find(entry => entry.id === jobId)
  const chosen = items.find(item => item.id === (job?.itemId ?? itemId))
  const areas = inventory.areas.filter(area => area.storeId === store.id)
  const { post, busy, error } = useMutation()
  if (!chosen || !manager && !job) return <p className="muted">Chưa có việc prep được giao.</p>
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const result = await post<{ jars: Label[] }>('finish_prep', {
      jobId: jobId || undefined, itemId: chosen!.id, preparedOn: values.get('day'), areaId: values.get('area'),
      jars: Array.from({ length: rows }, (_, i) => ({ quantity: { value: decimal(values.get('amount' + i)), unitId: values.get('unit' + i) } })),
    })
    if (result) { form.reset(); setJobId(''); setRows(1); done(result.value.jars) }
  }
  return <form className="panel" onSubmit={submit}>
    <h2>Ghi mẻ mới</h2>
    {jobs.length > 0 && <label>Việc đã giao<select value={jobId} onChange={event => setJobId(event.target.value)}>
      {manager && <option value="">Tự làm một mẻ</option>}
      {jobs.map(entry => <option key={entry.id} value={entry.id}>{entry.itemName} · {entry.assignedTo}</option>)}</select></label>}
    {!job && <label>Món<select value={itemId} onChange={event => setItemId(event.target.value)}>
      {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    <div className="form-grid"><label>Ngày làm<input name="day" type="date" defaultValue={store.today} max={store.today} required /></label>
      <label>Để tại<select name="area" defaultValue={store.id + '-back'}>
        {areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}</select></label></div>
    {Array.from({ length: rows }, (_, i) => <div className="form-grid" key={i}>
      <label>Hũ {i + 1} số lượng<input name={'amount' + i} inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,9})?" required /></label>
      <label>Đơn vị hũ {i + 1}<select key={chosen.id} name={'unit' + i} defaultValue={chosen.unit}>
        {chosen.units.map(unit => <option key={unit} value={unit}>{unitLabel(unit)}</option>)}</select></label>
    </div>)}
    <div className="button-row">
      <button type="button" className="secondary" disabled={rows >= 60 || busy} onClick={() => setRows(rows + 1)}>Thêm hũ</button>
      {rows > 1 && <button type="button" className="secondary" disabled={busy} onClick={() => setRows(rows - 1)}>Bỏ dòng cuối</button>}
      <button disabled={busy}>Lưu mẻ</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </form>
}

function JarAction({ row, store, unit, manager, disabled, submit }: {
  row: StockRow; store: Store; unit: string; manager: boolean; disabled: boolean
  submit: (change: JarChange) => Promise<void>
}) {
  const label = row.label!
  const expired = label.useBy && label.useBy < store.today && !label.needsReview
  const [mode, setMode] = useState<'report' | 'dispose' | 'verify' | ''>('')
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const hasResolution = label.needsReview && manager
    void submit({
      action: hasResolution ? 'resolve_jar' : 'report_jar',
      requestId: crypto.randomUUID(),
      jarRef: label.jarRef,
      payload: {
        stockId: row.id, reason: values.get('reason'), quantity: mode === 'dispose' ? { value: decimal(values.get('quantity')), unitId: unit } : null,
        disposition: mode === 'dispose' ? 'expired_disposed' : 'needs_review',
        resolution: mode === 'verify' ? 'confirm_dates' : 'dispose',
        preparedOn: values.get('made'), useBy: values.get('expiry'),
      },
    })
    setMode('')
  }
  return <>
    <div className="button-row">
      {expired && <button className="secondary" type="button" disabled={disabled} onClick={() => setMode('dispose')}>Đã bỏ hũ</button>}
      {!label.needsReview && <button className="secondary" type="button" disabled={disabled} onClick={() => setMode('report')}>Cần kiểm tra</button>}
      {label.needsReview && manager && <>
        <button className="secondary" type="button" disabled={disabled} onClick={() => setMode('verify')}>Xác minh tem</button>
        <button className="secondary" type="button" disabled={disabled} onClick={() => setMode('dispose')}>Ghi bỏ hũ</button></>}
    </div>
    {mode && <form className="stack" onSubmit={save}>
      {mode === 'verify' && <div className="form-grid">
        <label>Ngày làm đã xác minh<input name="made" type="date" defaultValue={label.preparedOn ?? ''} required /></label>
        <label>Hạn dùng đã xác minh<input name="expiry" type="date" defaultValue={label.useBy ?? ''} required /></label>
      </div>}
      {mode === 'dispose' && <label>Lượng thực bỏ ({unitLabel(unit)})<input name="quantity" inputMode="decimal" defaultValue={row.quantity} required /></label>}
      <label>Lý do<input name="reason" defaultValue={expired && mode === 'dispose' ? 'Hết hạn' : ''} required maxLength={300} /></label>
      <div className="button-row"><button disabled={disabled}>Xác nhận</button><button type="button" className="secondary" onClick={() => setMode('')}>Hủy</button></div>
    </form>}
  </>
}

export default function PrepPage({ context, inventory, store, refresh }: {
  context: UserContext; inventory: Inventory; store: Store; refresh: () => void
}) {
  const jobs = useQuery<Job[]>('read_prep', context.actor.id)
  const [label, setLabel] = useState<Label | null>(null)
  const [message, setMessage] = useState('')
  const manager = context.actor.role === 'manager'
  const jarChange = useJarChange(context.actor.id, store.id, () => { setMessage('Đã ghi nhận xử lý hũ.'); refresh() })
  const pending = jarChange.pending
  const jars = inventory.stock.filter(row => row.storeId === store.id && row.label && Number(row.quantity) > 0)
  const activeJobs = (jobs.value ?? []).filter(job => !job.completedAt)

  return <>
    <div className="page-heading"><div><h1>Làm mẻ</h1><p className="muted">{store.name}</p></div></div>
    {message && <p className="notice" role="status">{message}</p>}
    {pending && <div className="notice">
      <span>Hũ {pending.jarRef} · đang chờ xác nhận</span>
      <button disabled={jarChange.busy} onClick={() => void jarChange.submit(pending)}>Thử gửi lại</button>
    </div>}
    {jarChange.error && <p className="error" role="alert">{jarChange.error}</p>}
    {jobs.error && <p className="error" role="alert">{jobs.error}</p>}
    {store.id === 'norcross' && <>
      {manager && <Assignment context={context} inventory={inventory} done={() => { jobs.reload(); setMessage('Đã phân công chuẩn bị.') }} />}
      <BatchForm key={activeJobs.map(job => job.id).join(':')} manager={manager} jobs={activeJobs} store={store} inventory={inventory}
        done={labels => { setLabel(labels[0] ?? null); setMessage('Đã lưu mẻ.'); jobs.reload(); refresh() }} />
    </>}
    <section className="stack"><h2>Hũ đang có tại {store.name}</h2>
      {jars.length === 0 && <p className="muted">Chưa có hũ đang lưu.</p>}
      {jars.map(row => {
        const item = inventory.items.find(value => value.id === row.itemId)
        if (!item || !row.label) return null
        const tag = row.label
        const status = tag.needsReview ? 'Cần kiểm tra' : tag.useBy && tag.useBy < store.today ? 'Quá hạn' : 'Còn hạn'
        return <article className="panel" key={row.id}>
          <div className="item-title"><strong>{tag.itemName} · {tag.jarRef}</strong><span className={'status' + (status !== 'Còn hạn' ? ' status-warn' : '')}>{status}</span></div>
          <p>{quantityLabel(row.quantity,item.unit)} · Hạn dùng {labelDate(tag.useBy)}</p>
          <div className="button-row"><button className="secondary" onClick={() => setLabel(tag)}>Xem tem</button></div>
          <JarAction row={row} store={store} unit={item.unit} manager={manager}
            disabled={jarChange.busy || pending !== null} submit={jarChange.submit} />
        </article>
      })}
    </section>
    {label && <JarLabel label={label} close={() => setLabel(null)} />}
  </>
}

import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Inventory, JarLabel as Label, StockRow, Store, UserContext } from '../../../supabase/functions/_shared/contracts'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import DateField from '../../components/DateField'
import Icon from '../../components/Icon'
import { useNewJarFocus } from '../../components/useNewJarFocus'
import { useMutation } from '../../data/useWorkflow'
import PinDialog from '../../components/PinDialog'
import JarLabel from './JarLabel'
import { useJarChange, type JarChange } from './useJarChange'

const decimal = (value: FormDataEntryValue | null) => String(value ?? '').trim().replace(',', '.')

function BatchForm({ inventory, store, context, done }: {
  inventory: Inventory; store: Store; context: UserContext; done: (labels: Label[]) => void
}) {
  const { t, unit, area: areaName } = useLocale()
  const items = inventory.items.filter(item => item.prep)
  const productCounts = new Map<string, number>()
  for (const entry of items) {
    const key = entry.productId ?? entry.id
    productCounts.set(key, (productCounts.get(key) ?? 0) + 1)
  }
  const [itemId, setItemId] = useState(items[0]?.id ?? '')
  const [preparedOn, setPreparedOn] = useState(store.today)
  const [rows, setRows] = useState(1)
  const [pending, setPending] = useState<{ form: HTMLFormElement; payload: Record<string, unknown> }>()
  const { newJarInput, revealJar } = useNewJarFocus()
  const chosen = items.find(item => item.id === itemId)
  const areas = inventory.areas.filter(area => area.storeId === store.id)
  const { post, busy, error, clearError } = useMutation(context.actor.id)
  if (!chosen) return null
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !chosen) return
    const form = event.currentTarget
    const values = new FormData(form)
    const payload = {
      itemId: chosen.id, preparedOn, areaId: values.get('area'),
      jars: Array.from({ length: rows }, (_, i) => ({
        quantity: { value: decimal(values.get('amount' + i)), unitId: values.get('unit' + i) },
      })),
    }
    clearError()
    if (context.actor.stationStoreId) setPending({ form, payload })
    else void save(form, payload)
  }
  async function save(form: HTMLFormElement, payload: Record<string, unknown>, pin?: string) {
    const result = await post<{ jars: Label[] }>('finish_prep', payload, undefined, pin)
    if (result) { setPending(undefined); form.reset(); setRows(1); setPreparedOn(store.today); done(result.value.jars) }
  }
  return <><form className="panel batch-form" onSubmit={submit}>
    <h2>{t('newBatch')}</h2>
    <label>{t('item')}<select value={itemId} disabled={busy} onChange={event => setItemId(event.target.value)}>
      {items.map(item => <option key={item.id} value={item.id}>
        {(productCounts.get(item.productId ?? item.id) ?? 0) > 1 ? `${item.name} · ${unit(item.unit)}` : item.name}
      </option>)}</select></label>
    <div className="batch-details"><DateField label={t('preparedOn')} value={preparedOn}
      onChange={setPreparedOn} max={store.today} disabled={busy} required />
      <label>{t('place')}<select name="area" defaultValue={store.id + '-back'} disabled={busy}>
        {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}</select></label></div>
    {Array.from({ length: rows }, (_, i) => <fieldset className="jar-input" key={i}
      disabled={busy} data-new-jar={newJarInput === 'prep-quantity-' + i || undefined}>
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
      <button disabled={busy}>{t('saveBatch')}</button>
    </div>
    {error && !pending && <p className="error" role="alert">{error}</p>}
  </form>
    {pending && <PinDialog action={t('saveBatch')} busy={busy} error={error || undefined}
      close={() => { clearError(); setPending(undefined) }} submit={pin => void save(pending.form, pending.payload, pin)} />}
  </>
}

function JarAction({ row, store, unit, manager, disabled, submit, lead }: {
  row: StockRow; store: Store; unit: string; manager: boolean; disabled: boolean
  submit: (change: JarChange) => void; lead?: ReactNode
}) {
  const { t, unit: unitName } = useLocale()
  const label = row.label!
  const expired = label.useBy && label.useBy < store.today && !label.needsReview
  const [mode, setMode] = useState<'dispose' | 'verify' | ''>('')
  const [preparedOn, setPreparedOn] = useState(label.preparedOn ?? '')
  const [useBy, setUseBy] = useState(label.useBy ?? '')
  const hasResolution = label.needsReview && manager
  if (!expired && !hasResolution) return lead ? <div className="button-row">{lead}</div> : null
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
      {lead}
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
  const [preview, setPreview] = useState<{ jars: Label[]; index: number }>()
  const [pinChange, setPinChange] = useState<JarChange>()
  const [message, setMessage] = useState<MessageKey | ''>('')
  const manager = context.actor.role === 'manager'
  const jarChange = useJarChange(context.actor.id, store.id, () => { setMessage('jarSaved'); refresh() })
  const pending = jarChange.pending
  const jars = inventory.stock.filter(row => row.storeId === store.id && row.label && Number(row.quantity) > 0)
  const label = preview?.jars[preview.index]
  function submitChange(change: JarChange) {
    jarChange.clearError()
    if (context.actor.stationStoreId) setPinChange(change)
    else void jarChange.submit(change)
  }

  return <>
    {message && <p className="notice" role="status">{t(message)}</p>}
    {pending && <div className="notice">
      <span>{t('jarPending', { ref: pending.jarRef })}</span>
      <button disabled={jarChange.busy} onClick={() => submitChange(pending)}>{t('retrySend')}</button>
    </div>}
    {jarChange.error && !pinChange && <p className="error" role="alert">{jarChange.error}</p>}
    <div className="prep-layout">
      <BatchForm context={context} store={store} inventory={inventory}
        done={jars => { setPreview({ jars, index: 0 }); setMessage('batchSaved'); refresh() }} />
      <section className="stack prep-jars"><h2>{t('storeJars', { store: store.name })}</h2>
        {jars.length === 0 && <p className="panel empty-state">{t('noJars')}</p>}
        {jars.map(row => {
          const item = inventory.items.find(value => value.id === row.itemId)
          if (!item || !row.label) return null
          const tag = row.label
          const status = tag.needsReview ? 'notAvailableForUse' : tag.useBy && tag.useBy < store.today ? 'expired' : 'withinDate'
          return <article className="panel jar-record" key={row.id}>
            <div className="item-title"><div><h3>{tag.itemName}</h3><span className="jar-reference">{tag.jarRef}</span></div>
              <span className={'status' + (status !== 'withinDate' ? ' status-warn' : '')}>{t(status)}</span></div>
            <p>{amount(row.quantity, item.unit)} <span className="muted">· {t('useBy')} {date(tag.useBy)}</span></p>
            <JarAction row={row} store={store} unit={item.unit} manager={manager}
              disabled={jarChange.busy || pending !== null} submit={submitChange}
              lead={<button className="secondary" type="button" onClick={() => setPreview({ jars: [tag], index: 0 })}>
                <Icon name="print" />{t('viewLabel')}
              </button>} />
          </article>
        })}
      </section>
    </div>
    {pinChange && <PinDialog action={t('confirm')} busy={jarChange.busy} error={jarChange.error || undefined}
      close={() => { jarChange.clearError(); setPinChange(undefined) }} submit={pin => {
        void jarChange.submit(pinChange, pin).then(saved => { if (saved) setPinChange(undefined) })
      }} />}
    {label && preview && <JarLabel label={label} close={() => setPreview(undefined)}
      sequence={preview.jars.length > 1 ? {
        index: preview.index, total: preview.jars.length, select: index => setPreview({ ...preview, index }),
      } : undefined} />}
  </>
}

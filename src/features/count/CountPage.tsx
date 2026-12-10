import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Actor, Area, Inventory, Item, Store } from '../../../supabase/functions/_shared/contracts'
import DateField from '../../components/DateField'
import Icon from '../../components/Icon'
import PageHeading from '../../components/PageHeading'
import PinDialog from '../../components/PinDialog'
import { useNewJarFocus } from '../../components/useNewJarFocus'
import { sumQuantities } from '../../data/values'
import { useMutation } from '../../data/useWorkflow'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import { asObservation, countQuantityPattern, initialLines, newLine, restoreCountDraft, validCountQuantity } from './countContract'
import type { CountDraft, DraftLine } from './countContract'
import { loadDraft, saveDraft } from './draftStore'
import SubmittedCounts from './SubmittedCounts'

type CountItem = { item: Item; rows: { item: Item; line: DraftLine; number: number }[] }
const quantityId = (key: string) => 'count-quantity-' + key
const isRecorded = (line: DraftLine) => validCountQuantity(line.quantity)

function CountLine({ line, item, areas, jarName, multiple, busy, invalid, highlight, edit, remove, addLocation }: {
  line: DraftLine; item: Item; areas: Area[]; jarName: string; multiple: boolean
  busy: boolean; invalid: boolean; highlight: boolean
  edit: (patch: Partial<DraftLine>) => void
  remove?: () => void
  addLocation?: (areaId: string) => void
}) {
  const { t, date, unit, area: areaName } = useLocale()
  const location = areas.find(area => area.id === line.areaId)
  const inputId = quantityId(line.key)
  const qualifier = item.prep ? jarName : [item.productId && unit(line.unitId), multiple && location && areaName(location.name)]
    .filter(Boolean).join(' · ')
  const otherLocation = addLocation && areas.find(area => area.id !== line.areaId)
  return <div className="count-line" data-new-jar={highlight || undefined}>
    {item.prep && <div className="count-jar-heading">
      <strong>{jarName}</strong>
      {line.jarId && <small>{t('useBy')} {date(line.useBy || null)}</small>}
      {remove && <button type="button" className="icon-button" aria-label={t('removeJarNamed', { jar: jarName })}
        disabled={busy} onClick={remove}><Icon name="close" /></button>}
    </div>}
    <div className="count-line-fields">
      <div className="count-inputs">
        <label>{t('quantity')}<input id={inputId} aria-label={multiple || item.productId
          ? t('countJarQuantity', { item: item.name, jar: qualifier })
          : t('itemQuantity', { item: item.name })}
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
        </select></label> : <span className="count-unit" id={inputId + '-unit'}>{unit(line.unitId)}</span>}
      </div>
      {line.stockId || (!item.prep && multiple)
        ? location && <small className="count-fixed-location"><Icon name="pin" />{areaName(location.name)}</small>
        : <label className="count-line-location">{t('location')}<select value={line.areaId} disabled={busy}
          onChange={event => edit({ areaId: event.target.value })}>
          {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}
        </select></label>}
      {!item.prep && remove && location && <button type="button" className="icon-button count-remove-location"
        aria-label={t('countRemoveLocation', { location: areaName(location.name) })} disabled={busy} onClick={remove}>
        <Icon name="close" />
      </button>}
    </div>
    {otherLocation && <button type="button" className="text-button count-add-jar" disabled={busy}
      aria-describedby={item.productId ? inputId + '-unit' : undefined}
      onClick={() => addLocation?.(otherLocation.id)}>
      <Icon name="plus" />{t('countAddLocation', { location: areaName(otherLocation.name) })}
    </button>}
    {invalid && <small id={inputId + '-help'} className="error" role="alert">{t('countQuantityFormat')}</small>}
    {item.prep && !line.jarId && Number(line.quantity.replace(',', '.')) > 0 && <div className="form-grid count-dates">
      <DateField label={t('preparedOn')} value={line.preparedOn} disabled={busy}
        onChange={preparedOn => edit({ preparedOn })} />
      <DateField label={t('useBy')} value={line.useBy} disabled={busy}
        onChange={useBy => edit({ useBy })} />
    </div>}
  </div>
}

export default function CountPage({ actor, inventory, store, refresh, storeSelector, initialFilter }: {
  actor: Actor; inventory: Inventory; store: Store; refresh: () => void; storeSelector: ReactNode; initialFilter: string
}) {
  const { t, date, amount, unit, area: areaName, category: categoryName } = useLocale()
  const key = [actor.id, store.id].join(':')
  const [editing, setDraft] = useState<CountDraft>()
  const [loaded, setLoaded] = useState(false)
  const [saved, setSaved] = useState<MessageKey | ''>('')
  const [message, setMessage] = useState<MessageKey | ''>('')
  const [submitter, setSubmitter] = useState<string>()
  const [pinOpen, setPinOpen] = useState(false)
  const [filter, setFilter] = useState(initialFilter)
  const [areaFilter, setAreaFilter] = useState('')
  const [packageChoices, setPackageChoices] = useState<Record<string, string>>({})
  const [expandedCategory, selectCategory] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [onlyRemaining, setOnlyRemaining] = useState(false)
  const [focusedItem, setFocusedItem] = useState<string | null>(null)
  const [invalidLine, setInvalidLine] = useState<{ key: string } | null>(null)
  const { newJarInput, revealJar } = useNewJarFocus()
  const { post, busy, error, clearError } = useMutation(actor.id)
  const initial = useMemo<CountDraft>(() => ({
    id: crypto.randomUUID(), businessDate: store.today, lines: initialLines(inventory, store),
  }), [inventory, store])
  const draft = useMemo(() => editing ? restoreCountDraft(editing, initial, inventory, store) : initial,
    [editing, initial, inventory, store])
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
    if (invalidLine) document.getElementById(quantityId(invalidLine.key))?.focus()
  }, [invalidLine])

  function choosePackage(productId: string, itemId: string) {
    setPackageChoices(current => current[productId] === itemId ? current : { ...current, [productId]: itemId })
  }
  function setLines(lines: DraftLine[]) {
    const next = { ...draft, id: crypto.randomUUID(), lines }
    setDraft(next)
    setMessage('')
    void saveDraft(key, next).then(() => setSaved('draftSaved'))
      .catch(() => setSaved('draftFailed'))
  }
  function edit(line: DraftLine, patch: Partial<DraftLine>) {
    if (invalidLine?.key === line.key && patch.quantity !== undefined) setInvalidLine(null)
    setLines(draft.lines.map(row => row.key === line.key
      ? { ...row, ...patch, observedAt: new Date().toISOString() } : row))
  }
  function addLine(item: Item, areaId: string) {
    const line = newLine(item.id, areaId, item.unit)
    const lines = [...draft.lines]
    const position = lines.map(existing => existing.itemId).lastIndexOf(item.id) + 1
    lines.splice(position, 0, line)
    setLines(lines)
    if (areaFilter && areaFilter !== areaId) setAreaFilter('')
    revealJar(quantityId(line.key))
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !hasEntries) return
    const invalid = draft.lines.find(line => line.quantity.trim() && !validCountQuantity(line.quantity))
    if (invalid) {
      const item = itemById.get(invalid.itemId)
      setFilter('')
      setAreaFilter('')
      setOnlyRemaining(false)
      selectCategory(item?.category ?? null)
      if (item?.productId) choosePackage(item.productId, item.id)
      setInvalidLine({ key: invalid.key })
      return
    }
    clearError()
    if (actor.stationStoreId) setPinOpen(true)
    else void sendCount()
  }
  async function sendCount(pin?: string) {
    const result = await post('submit_count', {
      storeId: store.id, businessDate: draft.businessDate, lines: draft.lines.map(asObservation),
    }, draft.id, pin)
    if (result) {
      setPinOpen(false)
      setSaved('')
      void saveDraft(key, null).catch(() => setSaved('draftReset'))
      setSubmitter(result.actorName)
      setMessage(result.status === 'needs_review' ? 'countReview' : 'countSaved')
      refresh()
    }
  }

  if (!loaded) return <p className="panel" role="status">{t('countOpening')}</p>

  const recorded = draft.lines.filter(isRecorded).length
  const hasEntries = draft.lines.some(line => line.quantity.trim())
  const query = filter.trim().toLocaleLowerCase()
  const groups = new Map<string, Map<string, CountItem>>()
  const packagesByProduct = new Map<string, Item[]>()
  for (const item of inventory.items) {
    if (!item.productId) continue
    const packages = packagesByProduct.get(item.productId) ?? []
    packages.push(item)
    packagesByProduct.set(item.productId, packages)
  }
  const packageAmounts = new Map<string, string[]>()
  const itemLineCounts = new Map<string, number>()
  for (const line of draft.lines) {
    const number = (itemLineCounts.get(line.itemId) ?? 0) + 1
    itemLineCounts.set(line.itemId, number)
    const item = itemById.get(line.itemId)
    const productId = item?.productId ?? line.itemId
    if (item?.productId && (!areaFilter || line.areaId === areaFilter) && isRecorded(line)) {
      const values = packageAmounts.get(item.id) ?? []
      values.push(line.quantity.trim().replace(',', '.'))
      packageAmounts.set(item.id, values)
    }
    if (!item || (areaFilter && line.areaId !== areaFilter) || !item.name.toLocaleLowerCase().includes(query)
      || (onlyRemaining && productId !== focusedItem && isRecorded(line))) continue
    let group = groups.get(item.category)
    if (!group) {
      group = new Map()
      groups.set(item.category, group)
    }
    const entry = group.get(productId) ?? { item, rows: [] }
    entry.rows.push({ item, line, number })
    group.set(productId, entry)
  }
  const filteredArea = areas.find(area => area.id === areaFilter)
  const firstCategory = groups.keys().next().value

  return <>
    <PageHeading title={t('count')} className="count-heading"
      detail={<><Icon name="calendar" />{actor.stationStoreId && store.name + ' · '}{date(draft.businessDate)}</>}
      actions={storeSelector} />
    <div className="count-view-switch">
      <div className="segments" role="group" aria-label={t('count')}>
        <button type="button" aria-pressed={!showHistory} onClick={() => setShowHistory(false)}>{t('countEntry')}</button>
        <button type="button" aria-pressed={showHistory} onClick={() => setShowHistory(true)}>
          <Icon name="history" />{t('countHistory')}
        </button>
      </div>
    </div>

    {showHistory ? <SubmittedCounts actor={actor} store={store} refresh={refresh} /> : message
      ? <div className="notice count-confirmation" role="status">
        <Icon name="check" /><span>{t(message)}{submitter && <small className="count-submitter">{t('countSavedBy', { name: submitter })}</small>}</span><button type="button" onClick={() => {
          setDraft(undefined)
          setPackageChoices({})
          setMessage('')
        }}>{t('newCount')}</button>
      </div> : <>
      <div className="count-toolbar">
        <label className="search-field"><Icon name="search" />
          <input type="search" aria-label={t('search')} value={filter} placeholder={t('search')}
            onChange={event => setFilter(event.target.value)} />
        </label>
        <select className="count-area-filter" aria-label={t('countLocationFilter')} value={areaFilter}
          onChange={event => setAreaFilter(event.target.value)}>
          <option value="">{t('locations')}</option>
          {areas.map(area => <option key={area.id} value={area.id}>{areaName(area.name)}</option>)}
        </select>
        <button type="button" className="filter-toggle count-remaining" aria-pressed={onlyRemaining}
          onClick={() => { setOnlyRemaining(!onlyRemaining); setFocusedItem(null) }}>{t('countOnlyRemaining')}</button>
      </div>
      {draft.previousLines && draft.previousLines.length > 0 && <details className="panel">
        <summary>{t('previousDraftEntries')} ({draft.previousLines.length})</summary>
        <p className="muted">{t('previousDraftHelp')}</p>
        <ul>{draft.previousLines.map(line => {
          const item = itemById.get(line.itemId) ?? inventory.items.find(entry => entry.productId === line.itemId)
          const location = areas.find(area => area.id === line.areaId)?.name ?? (line.areaId.endsWith('-main') ? 'Khu chung' : '')
          return <li key={line.key}>{item?.name ?? line.itemId} · {amount(line.quantity, line.unitId)}
            {location && ' · ' + areaName(location)}</li>
        })}</ul>
      </details>}
      <form onSubmit={submit} className="stack count-form" noValidate>
      {Array.from(groups, ([category, items], index) => {
        const open = Boolean(query) || category === (expandedCategory ?? firstCategory)
        const sectionId = 'count-category-' + index
        const rows = [...items.values()].flatMap(entry => entry.rows)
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
            {open && Array.from(items, ([productId, { item, rows }]) => {
              const packages = packagesByProduct.get(productId) ?? []
              const chosen = packages.find(option => option.id === packageChoices[productId])
              const addAt = chosen && filteredArea && !draft.lines.some(line => line.itemId === chosen.id
                && line.areaId === filteredArea.id) ? filteredArea : undefined
              const firstPackage = (rows.find(({ line }) => line.quantity.trim()) ?? rows[0]).item
              const selectedPackage = chosen && (addAt || rows.some(row => row.item.id === chosen.id)) ? chosen : firstPackage
              const hasPackagePicker = packages.length > 1
              const visibleRows = hasPackagePicker ? rows.filter(row => row.item.id === selectedPackage.id) : rows
              const otherAmounts = hasPackagePicker ? packages.flatMap(option => {
                const values = packageAmounts.get(option.id)
                return option.id !== selectedPackage.id && values ? [amount(sumQuantities(values), option.unit)] : []
              }) : []
              return <article className="count-item" key={productId}
                onFocusCapture={() => {
                  if (hasPackagePicker) choosePackage(productId, selectedPackage.id)
                  setFocusedItem(productId)
                }} onBlurCapture={event => {
                  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setFocusedItem(null)
                }}>
                <div className="count-item-heading">
                  <h3>{item.name}</h3>
                  {hasPackagePicker && <label className="count-package">{t('unit')}
                    <select value={selectedPackage.id} aria-label={t('itemUnit', { item: item.name })} disabled={busy}
                      onChange={event => choosePackage(productId, event.target.value)}>
                      {packages.map(option => <option key={option.id} value={option.id}>{unit(option.unit)}</option>)}
                    </select>
                  </label>}
                </div>
                {visibleRows.map(({ item: variant, line, number }) => {
                  const multiple = (itemLineCounts.get(variant.id) ?? 0) > 1
                  return <CountLine key={line.key} line={line} item={variant} areas={areas}
                    jarName={line.jarRef ?? t('jarNumber', { number })} multiple={multiple}
                    busy={busy} invalid={invalidLine?.key === line.key} highlight={newJarInput === quantityId(line.key)}
                    edit={patch => edit(line, patch)}
                    remove={!line.stockId && multiple ? () => setLines(draft.lines.filter(row => row.key !== line.key)) : undefined}
                    addLocation={!variant.prep && !multiple ? areaId => addLine(variant, areaId) : undefined} />
                })}
                {addAt && visibleRows.length === 0 && <button type="button" className="text-button count-add-jar" disabled={busy}
                  onClick={() => addLine(selectedPackage, addAt.id)}>
                  <Icon name="plus" />{t('countAddLocation', { location: areaName(addAt.name) })}
                </button>}
                {otherAmounts.length > 0 && <small>{t('recordedPackages', { amount: otherAmounts.join(' · ') })}</small>}
                {item.prep && <button type="button" className="text-button count-add-jar" disabled={busy}
                  onClick={() => addLine(item, rows[rows.length - 1].line.areaId)}>
                  <Icon name="plus" />{t('addJar')}
                </button>}
              </article>
            })}
          </div>
        </section>
      })}
      {groups.size === 0 && <p className="panel empty-state">{t('noCountMatches')}</p>}
      <div className={'submit-dock' + (hasEntries ? '' : ' submit-dock-empty')}>
        {error && !pinOpen && <p className="error" role="alert">{error}</p>}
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
    {pinOpen && <PinDialog action={t('sendCount')} busy={busy} error={error || undefined}
      close={() => { clearError(); setPinOpen(false) }} submit={pin => void sendCount(pin)} />}
  </>
}

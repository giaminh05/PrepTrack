import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Actor, Area, Inventory, Item, Store } from '../../../supabase/functions/_shared/contracts'
import DateField from '../../components/DateField'
import Icon from '../../components/Icon'
import PageHeading from '../../components/PageHeading'
import PinDialog from '../../components/PinDialog'
import { useNewJarFocus } from '../../components/useNewJarFocus'
import { useMutation } from '../../data/useWorkflow'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'
import { asObservation, countQuantityPattern, findZeroStockBin, initialLines, newLine, restoreCountDraft, validCountQuantity } from './countContract'
import type { CountDraft, DraftLine } from './countContract'
import { loadDraft, saveDraft } from './draftStore'
import SubmittedCounts from './SubmittedCounts'

type CountItem = { item: Item; rows: { item: Item; line: DraftLine; number: number }[] }
const quantityId = (key: string) => 'count-quantity-' + key
const slotKey = (itemId: string, areaId: string) => itemId + ':' + areaId
const isRecorded = (line: DraftLine) => validCountQuantity(line.quantity)

function CountLine({ line, item, areas, jarName, multiple, busy, invalid, highlight, bookAmount, onMarkZero, unitPicker, areaDisabled, onAreaChange, edit, remove }: {
  line: DraftLine; item: Item; areas: Area[]; jarName: string; multiple: boolean
  busy: boolean; invalid: boolean; highlight: boolean; bookAmount?: string; onMarkZero?: () => void; unitPicker?: ReactNode
  areaDisabled?: (areaId: string) => boolean
  onAreaChange?: (areaId: string) => void
  edit: (patch: Partial<DraftLine>) => void
  remove?: () => void
}) {
  const { t, date, unit, area: areaName } = useLocale()
  const location = areas.find(area => area.id === line.areaId)
  const inputId = quantityId(line.key)
  const qualifier = item.prep ? jarName : [item.productId && unit(line.unitId), multiple && location && areaName(location.name)]
    .filter(Boolean).join(' · ')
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
        {unitPicker ?? (item.units.length > 1 ? <label>{t('unit')}<select value={line.unitId} disabled={busy}
          onChange={event => edit({ unitId: event.target.value })}>
          {item.units.map(unitId => <option key={unitId} value={unitId}>{unit(unitId)}</option>)}
        </select></label> : <span className="count-unit" id={inputId + '-unit'}>{unit(line.unitId)}</span>)}
      </div>
      {line.stockId
        ? location && <small className="count-fixed-location"><Icon name="pin" />{areaName(location.name)}</small>
        : <label className="count-line-location">{t('location')}<select value={line.areaId} disabled={busy}
          onChange={event => onAreaChange ? onAreaChange(event.target.value) : edit({ areaId: event.target.value })}>
          {areas.map(area => <option key={area.id} value={area.id} disabled={areaDisabled?.(area.id)}>{areaName(area.name)}</option>)}
        </select></label>}
      {!item.prep && remove && location && <button type="button" className="icon-button count-remove-location"
        aria-label={t('countRemoveLocation', { location: areaName(location.name) })} disabled={busy} onClick={remove}>
        <Icon name="close" />
      </button>}
    </div>
    {bookAmount && <div className="count-stock-hint">
      <small>{t('countBookHint', { amount: bookAmount })}</small>
      {onMarkZero && line.quantity.trim() !== '0' && <button type="button" className="secondary count-mark-zero"
        aria-label={t('countMarkZeroNamed', { item: qualifier ? `${item.name} · ${qualifier}` : item.name })}
        disabled={busy} onClick={onMarkZero}>{t('countMarkZero')}</button>}
    </div>}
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
  const [activeLineKeys, setActiveLineKeys] = useState<string[]>([])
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
  const stockById = new Map(inventory.stock.map(row => [row.id, row]))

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

  useEffect(() => {
    setActiveLineKeys([])
  }, [key])

  function activateKey(lineKey: string) {
    setActiveLineKeys(current => current.includes(lineKey) ? current : [...current, lineKey])
  }
  function activateKeys(lineKeys: string[]) {
    setActiveLineKeys(current => {
      const missing = lineKeys.filter(lineKey => !current.includes(lineKey))
      return missing.length ? [...current, ...missing] : current
    })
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
    activateKey(line.key)
    setLines(draft.lines.map(row => row.key === line.key
      ? { ...row, ...patch, observedAt: new Date().toISOString() } : row))
  }
  function addLine(item: Item, areaId: string, visibleKeys?: Set<string>) {
    const productId = item.productId ?? item.id
    const placeholder = visibleKeys && draft.lines.find(other =>
      other.itemId === item.id && !visibleKeys.has(other.key) && !other.stockId && !other.quantity.trim())
    const line: DraftLine = placeholder
      ? { ...placeholder, areaId, unitId: item.unit, observedAt: new Date().toISOString() }
      : newLine(item.id, areaId, item.unit)
    const lines = placeholder ? draft.lines.filter(row => row.key !== placeholder.key) : [...draft.lines]
    let position = lines.length - 1
    while (position >= 0) {
      const existing = itemById.get(lines[position].itemId)
      if ((existing?.productId ?? lines[position].itemId) === productId) break
      position--
    }
    lines.splice(position + 1, 0, line)
    const keepVisible = visibleKeys
      ? draft.lines.filter(row => (itemById.get(row.itemId)?.productId ?? row.itemId) === productId && visibleKeys.has(row.key))
        .map(row => row.key)
      : []
    activateKeys([...keepVisible, line.key])
    setLines(lines)
    if (areaFilter && areaFilter !== areaId) setAreaFilter('')
    revealJar(quantityId(line.key))
  }
  function reassignLine(line: DraftLine, targetItem: Item, nextAreaId: string, visibleKeys: Set<string>) {
    const now = new Date().toISOString()
    activateKey(line.key)
    const placeholder = targetItem.id === line.itemId ? undefined : draft.lines.find(other =>
      other.key !== line.key && other.itemId === targetItem.id && !visibleKeys.has(other.key)
      && !other.stockId && !other.quantity.trim())
    const hasOtherOldItem = draft.lines.some(other => other.key !== line.key && other.itemId === line.itemId)
    const oldItem = itemById.get(line.itemId)
    const lines = draft.lines.flatMap(row => {
      if (row.key === line.key) {
        return [{ ...row, itemId: targetItem.id, unitId: targetItem.unit, areaId: nextAreaId, observedAt: now }]
      }
      if (placeholder && row.key === placeholder.key) {
        if (hasOtherOldItem) return []
        return [{ ...row, itemId: line.itemId, unitId: oldItem?.unit ?? line.unitId, areaId: line.areaId }]
      }
      return [row]
    })
    if (targetItem.id !== line.itemId && !placeholder && !hasOtherOldItem && oldItem) {
      // Preserve a hidden placeholder for the vacated variant so restoreCountDraft never re-adds a stale initial key.
      lines.push(newLine(line.itemId, line.areaId, oldItem.unit))
    }
    setLines(lines)
    if (areaFilter && areaFilter !== nextAreaId) setAreaFilter('')
  }
  function addProductLine(productId: string, variant: Item, areaId: string, visibleKeys: Set<string>) {
    const placeholder = draft.lines.find(other =>
      other.itemId === variant.id && !visibleKeys.has(other.key) && !other.stockId && !other.quantity.trim())
    const nextLine: DraftLine = placeholder
      ? { ...placeholder, areaId, unitId: variant.unit, observedAt: new Date().toISOString() }
      : newLine(variant.id, areaId, variant.unit)
    const remaining = placeholder ? draft.lines.filter(row => row.key !== placeholder.key) : [...draft.lines]
    let position = remaining.length - 1
    while (position >= 0) {
      const item = itemById.get(remaining[position].itemId)
      if ((item?.productId ?? remaining[position].itemId) === productId) break
      position--
    }
    const keepVisible = draft.lines
      .filter(row => (itemById.get(row.itemId)?.productId ?? row.itemId) === productId && visibleKeys.has(row.key))
      .map(row => row.key)
    remaining.splice(position + 1, 0, nextLine)
    activateKeys([...keepVisible, nextLine.key])
    setLines(remaining)
    if (areaFilter && areaFilter !== areaId) setAreaFilter('')
    revealJar(quantityId(nextLine.key))
  }
  function removeAddedLine(line: DraftLine) {
    setActiveLineKeys(current => current.filter(entry => entry !== line.key))
    setLines(draft.lines.filter(row => row.key !== line.key))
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
      setInvalidLine({ key: invalid.key })
      return
    }
    clearError()
    if (actor.stationStoreId) setPinOpen(true)
    else void sendCount()
  }
  async function sendCount(pin?: string) {
    const seenUncounted = new Set<string>()
    const payloadLines = draft.lines.filter(line => {
      if (line.stockId || line.jarId || line.quantity.trim()) return true
      const axis = slotKey(line.itemId, line.areaId)
      if (seenUncounted.has(axis)) return false
      seenUncounted.add(axis)
      return true
    })
    const result = await post('submit_count', {
      storeId: store.id, businessDate: draft.businessDate, lines: payloadLines.map(line => {
        const observation = asObservation(line)
        if (line.stockId || !line.quantity.trim() || itemById.get(line.itemId)?.prep) return observation
        const zeroBin = findZeroStockBin(inventory, store.id, line)
        return zeroBin ? { ...observation, stockId: zeroBin.id, basisRevision: zeroBin.revision } : observation
      }),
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
  const activeKeySet = new Set(activeLineKeys)
  const productLinesMap = new Map<string, DraftLine[]>()
  for (const line of draft.lines) {
    const item = itemById.get(line.itemId)
    if (!item) continue
    const productId = item.productId ?? item.id
    const list = productLinesMap.get(productId) ?? []
    list.push(line)
    productLinesMap.set(productId, list)
  }
  const visibleLineKeys = new Set<string>()
  for (const [productId, productLines] of productLinesMap) {
    if ((packagesByProduct.get(productId)?.length ?? 0) <= 1) {
      for (const line of productLines) visibleLineKeys.add(line.key)
      continue
    }
    const active = productLines.filter(line => Boolean(line.stockId) || line.quantity.trim() !== '' || activeKeySet.has(line.key))
    const shown = active.length > 0 ? active : productLines.slice(0, 1)
    for (const line of shown) visibleLineKeys.add(line.key)
  }
  const visibleDraftLines = draft.lines.filter(line => visibleLineKeys.has(line.key))
  const recorded = visibleDraftLines.filter(isRecorded).length
  const itemLineCounts = new Map<string, number>()
  for (const line of draft.lines) {
    if (!visibleLineKeys.has(line.key)) continue
    const number = (itemLineCounts.get(line.itemId) ?? 0) + 1
    itemLineCounts.set(line.itemId, number)
    const item = itemById.get(line.itemId)
    const productId = item?.productId ?? line.itemId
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
          setActiveLineKeys([])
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
              const hasPackagePicker = packages.length > 1
              const variants = hasPackagePicker ? packages : [item]
              const allVisibleProductLines = (productLinesMap.get(productId) ?? []).filter(line => visibleLineKeys.has(line.key))
              const allOccupied = new Set(allVisibleProductLines.map(line => slotKey(line.itemId, line.areaId)))
              const preferredAreaIds = [filteredArea?.id, rows[rows.length - 1]?.line.areaId, ...areas.map(area => area.id)]
                .filter((id, idx, arr): id is string => Boolean(id) && arr.indexOf(id) === idx)
              let nextSlot: { variant: Item; area: Area } | undefined
              for (const areaId of preferredAreaIds) {
                const area = areas.find(candidate => candidate.id === areaId)
                const variant = area && variants.find(candidate => !allOccupied.has(slotKey(candidate.id, area.id)))
                if (area && variant) {
                  nextSlot = { variant, area }
                  break
                }
              }
              const productMultiple = allVisibleProductLines.length > 1
              return <article className="count-item" key={productId}
                onFocusCapture={() => setFocusedItem(productId)}
                onBlurCapture={event => {
                  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setFocusedItem(null)
                }}>
                <div className="count-item-heading">
                  <h3>{item.name}</h3>
                </div>
                {rows.map(({ item: variant, line, number }) => {
                  const occupiedOther = new Set(allVisibleProductLines.filter(other => other.key !== line.key)
                    .map(other => slotKey(other.itemId, other.areaId)))
                  const packagePicker = hasPackagePicker && !line.stockId ? <label>{t('unit')}
                    <select id={'count-package-' + line.key} value={variant.id} aria-label={t('itemUnit', { item: item.name })} disabled={busy}
                      onChange={event => {
                        const target = packages.find(option => option.id === event.target.value)
                        if (!target) return
                        const nextArea = variant.prep || !occupiedOther.has(slotKey(target.id, line.areaId))
                          ? line.areaId
                          : areas.find(area => !occupiedOther.has(slotKey(target.id, area.id)))?.id
                        if (!nextArea) return
                        reassignLine(line, target, nextArea, visibleLineKeys)
                        requestAnimationFrame(() => document.getElementById('count-package-' + line.key)?.focus())
                      }}>
                      {packages.map(option => <option key={option.id} value={option.id}
                        disabled={!variant.prep && option.id !== line.itemId && !areas.some(area => !occupiedOther.has(slotKey(option.id, area.id)))}>
                        {unit(option.unit)}
                      </option>)}
                    </select>
                  </label> : null
                  const stockRow = line.stockId ? stockById.get(line.stockId) : undefined
                  const hasPositiveBook = Boolean(stockRow && Number(stockRow.quantity) > 0)
                  return <CountLine key={line.key} line={line} item={variant} areas={areas}
                    jarName={line.jarRef ?? t('jarNumber', { number })} multiple={productMultiple}
                    busy={busy} invalid={invalidLine?.key === line.key} highlight={newJarInput === quantityId(line.key)}
                    bookAmount={hasPositiveBook && stockRow ? amount(stockRow.quantity, variant.unit) : undefined}
                    onMarkZero={hasPositiveBook ? () => edit(line, { quantity: '0' }) : undefined}
                    unitPicker={packagePicker}
                    areaDisabled={variant.prep ? undefined : areaId => areaId !== line.areaId
                      && !variants.some(option => !occupiedOther.has(slotKey(option.id, areaId)))}
                    onAreaChange={variant.prep ? undefined : nextAreaId => {
                      const target = !occupiedOther.has(slotKey(variant.id, nextAreaId))
                        ? variant
                        : variants.find(option => !occupiedOther.has(slotKey(option.id, nextAreaId)))
                      if (!target) return
                      reassignLine(line, target, nextAreaId, visibleLineKeys)
                    }}
                    edit={patch => edit(line, patch)}
                    remove={!line.stockId && (variant.prep ? (itemLineCounts.get(variant.id) ?? 0) > 1 || productMultiple : productMultiple)
                      ? () => removeAddedLine(line) : undefined} />
                })}
                {!item.prep && nextSlot && <button type="button" className="text-button count-add-jar" disabled={busy}
                  onClick={() => addProductLine(productId, nextSlot.variant, nextSlot.area.id, visibleLineKeys)}>
                  <Icon name="plus" />{hasPackagePicker
                    ? t('countAddUnitOrLocation')
                    : t('countAddLocation', { location: areaName(nextSlot.area.name) })}
                </button>}
                {item.prep && <button type="button" className="text-button count-add-jar" disabled={busy}
                  onClick={() => addLine(rows[rows.length - 1].item, rows[rows.length - 1].line.areaId, visibleLineKeys)}>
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
            <strong>{t('countedLines', { done: recorded, total: visibleDraftLines.length })}</strong>
            <progress aria-label={t('countProgress')} max={Math.max(visibleDraftLines.length, 1)} value={recorded} />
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

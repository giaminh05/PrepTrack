import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { JarLabel as Label } from '../../../supabase/functions/_shared/contracts'
import { useLocale } from '../../locale'
import Icon from '../../components/Icon'
import labelPrintStyles from './label-print.css?inline'

function LabelContent({ label }: { label: Label }) {
  const { t, amount, date, record } = useLocale()
  return <div className="jar-label">
    <strong className="label-item">{label.itemName}</strong>
    <div className="label-meta"><strong>{amount(label.quantity.value, label.quantity.unitId)}</strong><span>{label.jarRef}</span></div>
    <div className="label-maker">{t('preparedBy')} {record(label.makerName)}</div>
    <div className="label-dates"><span>{t('preparedOn')}<br /><b>{date(label.preparedOn)}</b></span>
      <span>{t('useBy')}<br /><b>{date(label.useBy)}</b></span></div>
  </div>
}

export default function JarLabel({ label, close, sequence }: {
  label: Label
  close: () => void
  sequence?: { index: number; total: number; select: (index: number) => void }
}) {
  const { t } = useLocale()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = dialog.current
    modal?.showModal()
    return () => modal?.close()
  }, [])
  return <>
    <style>{labelPrintStyles}</style>
    <dialog ref={dialog} className="dialog-panel" aria-labelledby="label-title"
      onCancel={event => { event.preventDefault(); close() }}>
      <section className="dialog-inner">
        <div className="item-title">
          <h2 id="label-title">{t('viewLabel')}</h2>
          <button type="button" className="icon-button" aria-label={t('close')} title={t('close')} onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        {sequence && <p className="muted" role="status">{t('jarSequence', { position: sequence.index + 1, total: sequence.total })}</p>}
        <LabelContent label={label} />
        <button type="button" onClick={() => window.print()}><Icon name="print" />{t('print')}</button>
        {sequence && <div className="label-pagination">
          <button type="button" className="secondary" disabled={sequence.index === 0}
            onClick={() => sequence.select(sequence.index - 1)}>{t('previousLabel')}</button>
          <button type="button" className="secondary" disabled={sequence.index + 1 === sequence.total}
            onClick={() => sequence.select(sequence.index + 1)}>{t('nextLabel')}</button>
        </div>}
      </section>
    </dialog>
    {createPortal(<div id="print-output"><LabelContent label={label} /></div>, document.body)}
  </>
}

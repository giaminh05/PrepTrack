import { createPortal } from 'react-dom'
import type { JarLabel as Label } from '../../../supabase/functions/_shared/contracts'
import { useLocale } from '../../locale'
import './label-print.css'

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

export default function JarLabel({ label, close }: { label: Label; close: () => void }) {
  const { t } = useLocale()
  return <>
    <div className="dialog-backdrop">
      <section className="panel dialog-panel" role="dialog" aria-modal="true" aria-labelledby="label-title">
        <h2 id="label-title">{t('viewLabel')}</h2>
        <LabelContent label={label} />
        <div className="button-row">
          <button onClick={() => window.print()}>{t('print')}</button>
          <button className="secondary" onClick={close}>{t('close')}</button>
        </div>
      </section>
    </div>
    {createPortal(<div id="print-output"><LabelContent label={label} /></div>, document.body)}
  </>
}

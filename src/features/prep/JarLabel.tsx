import { createPortal } from 'react-dom'
import type { JarLabel as Label } from '../../../supabase/functions/_shared/contracts'
import { labelDate, quantityLabel } from '../../data/values'
import './label-print.css'

function LabelContent({ label }: { label: Label }) {
  return <div className="jar-label">
    <strong className="label-item">{label.itemName}</strong>
    <div className="label-meta"><strong>{quantityLabel(label.quantity.value, label.quantity.unitId)}</strong><span>{label.jarRef}</span></div>
    <div className="label-maker">Người làm {label.makerName}</div>
    <div className="label-dates"><span>Ngày làm<br /><b>{labelDate(label.preparedOn)}</b></span>
      <span>Hạn dùng<br /><b>{labelDate(label.useBy)}</b></span></div>
  </div>
}

export default function JarLabel({ label, close }: { label: Label; close: () => void }) {
  return <>
    <div className="dialog-backdrop">
      <section className="panel dialog-panel" role="dialog" aria-modal="true" aria-labelledby="label-title">
        <h2 id="label-title">Xem tem</h2>
        <LabelContent label={label} />
        <div className="button-row">
          <button onClick={() => window.print()}>In tem</button>
          <button className="secondary" onClick={close}>Đóng</button>
        </div>
      </section>
    </div>
    {createPortal(<div id="print-output"><LabelContent label={label} /></div>, document.body)}
  </>
}

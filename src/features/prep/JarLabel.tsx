import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { JarLabel as Label } from '../../../supabase/functions/_shared/contracts'
import Icon from '../../components/Icon'
import Modal from '../../components/Modal'
import { useLocale } from '../../locale'
import { labelInches, makeLabelArtwork } from './labelArtwork'
import type { LabelText } from './labelArtwork'
import labelPrintStyles from './label-print.css?inline'

function LabelContent({ text }: { text: LabelText }) {
  return <div className="jar-label">
    <strong className="label-item">{text.item}</strong>
    <div className="label-meta"><strong>{text.quantity}</strong><span>{text.reference}</span></div>
    <div className="label-maker">{text.maker}</div>
    <div className="label-dates"><span>{text.prepared.heading}<br /><b>{text.prepared.date}</b></span>
      <span>{text.useBy.heading}<br /><b>{text.useBy.date}</b></span></div>
  </div>
}

export default function JarLabel({ label, close, sequence }: {
  label: Label
  close: () => void
  sequence?: { index: number; total: number; select: (index: number) => void }
}) {
  const { t, amount, date, record } = useLocale()
  const [result, setResult] = useState<{ text: LabelText; artwork: string }>()
  const text = useMemo<LabelText>(() => ({
    item: label.itemName,
    quantity: amount(label.quantity.value, label.quantity.unitId),
    reference: label.jarRef,
    maker: t('preparedBy') + ' ' + record(label.makerName),
    prepared: { heading: t('preparedOn'), date: date(label.preparedOn) },
    useBy: { heading: t('useBy'), date: date(label.useBy) },
  }), [label, amount, t, record, date])
  const artwork = result?.text === text ? result.artwork : undefined

  useEffect(() => {
    let active = true
    void makeLabelArtwork(text).then(image => {
      if (active) setResult({ text, artwork: image })
    }).catch(() => { /* The HTML preview also prints at label size. */ })
    return () => { active = false }
  }, [text])

  return <>
    <style>{labelPrintStyles}</style>
    <Modal title={t('viewLabel')} close={close}>
      <div className="dialog-scroll label-dialog-content">
        <div className="label-preview">
          {artwork && <img className="label-artwork" src={artwork} alt="" />}
          <div className={artwork ? 'label-transcript' : undefined}><LabelContent text={text} /></div>
        </div>
        <div className="label-preview-meta">
          <small>{t('labelSize', { size: `${labelInches.width} × ${labelInches.height}` })}</small>
          {sequence && <small role="status">{t('jarSequence', { position: sequence.index + 1, total: sequence.total })}</small>}
        </div>
        {sequence && <div className="label-pagination">
          <button type="button" className="secondary" disabled={sequence.index === 0}
            onClick={() => sequence.select(sequence.index - 1)}>{t('previousLabel')}</button>
          <button type="button" className="secondary" disabled={sequence.index + 1 === sequence.total}
            onClick={() => sequence.select(sequence.index + 1)}>{t('nextLabel')}</button>
        </div>}
        <button type="button" onClick={() => window.print()}><Icon name="print" />{t('print')}</button>
      </div>
    </Modal>
    {createPortal(<div id="print-output" aria-hidden="true">
      {artwork ? <img className="label-artwork" src={artwork} alt="" /> : <LabelContent text={text} />}
    </div>, document.body)}
  </>
}

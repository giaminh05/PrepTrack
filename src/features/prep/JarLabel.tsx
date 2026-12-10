import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { JarLabel as Label } from '../../../supabase/functions/_shared/contracts'
import { useLocale } from '../../locale'
import Icon from '../../components/Icon'
import { labelInches, makeLabelDocument } from './labelDocument'
import type { LabelText } from './labelDocument'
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
  const dialog = useRef<HTMLDialogElement>(null)
  const [result, setResult] = useState<{ text: LabelText; artwork?: { preview: string; href: string } }>()
  const text = useMemo<LabelText>(() => ({
    item: label.itemName,
    quantity: amount(label.quantity.value, label.quantity.unitId),
    reference: label.jarRef,
    maker: t('preparedBy') + ' ' + record(label.makerName),
    prepared: { heading: t('preparedOn'), date: date(label.preparedOn) },
    useBy: { heading: t('useBy'), date: date(label.useBy) },
  }), [label, amount, t, record, date])
  const current = result?.text === text ? result : undefined
  const artwork = current?.artwork

  useEffect(() => {
    const modal = dialog.current
    modal?.showModal()
    return () => modal?.close()
  }, [])
  useEffect(() => {
    let active = true
    let href: string | undefined
    void makeLabelDocument(text).then(file => {
      if (!active) return
      href = URL.createObjectURL(file.pdf)
      setResult({ text, artwork: { preview: file.preview, href } })
    }).catch(() => {
      if (active) setResult({ text })
    })
    return () => {
      active = false
      if (href) URL.revokeObjectURL(href)
    }
  }, [text])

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
        <div className="label-preview">
          {artwork && <img className="label-artwork" src={artwork.preview} alt="" />}
          <div className={artwork ? 'label-transcript' : undefined}><LabelContent text={text} /></div>
        </div>
        <small>{t('labelSize', { size: `${labelInches.width} × ${labelInches.height}` })}</small>
        {artwork && <a className="button" href={artwork.href}
          download={'PrepTrack-' + text.reference.replace(/[^a-z0-9_-]/gi, '-') + '.pdf'}>{t('downloadLabelPdf')}</a>}
        {!current && <p className="muted" role="status">{t('preparingLabelPdf')}</p>}
        {current && !artwork && <p className="error" role="alert">{t('labelPdfFailed')}</p>}
        <button type="button" className="secondary" onClick={() => window.print()}><Icon name="print" />{t('print')}</button>
        {sequence && <div className="label-pagination">
          <button type="button" className="secondary" disabled={sequence.index === 0}
            onClick={() => sequence.select(sequence.index - 1)}>{t('previousLabel')}</button>
          <button type="button" className="secondary" disabled={sequence.index + 1 === sequence.total}
            onClick={() => sequence.select(sequence.index + 1)}>{t('nextLabel')}</button>
        </div>}
      </section>
    </dialog>
    {createPortal(<div id="print-output" aria-hidden="true">
      {artwork ? <img className="label-artwork" src={artwork.preview} alt="" /> : <LabelContent text={text} />}
    </div>, document.body)}
  </>
}

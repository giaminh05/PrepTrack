import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { useLocale } from '../locale'
import Icon from './Icon'

export default function Modal({ title, close, children, className = '' }: {
  title: string; close: () => void; children: ReactNode; className?: string
}) {
  const { t } = useLocale()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const panel = dialog.current
    const trigger = document.activeElement
    panel?.showModal()
    panel?.querySelector<HTMLElement>('[data-dialog-focus]')?.focus()
    return () => {
      panel?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={dialog} className={'dialog-panel ' + className} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); close() }}>
    <div className="dialog-frame">
      <header className="dialog-header">
        <h2 id={id}>{title}</h2>
        <button type="button" className="icon-button" aria-label={t('close')} onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      {children}
    </div>
  </dialog>
}

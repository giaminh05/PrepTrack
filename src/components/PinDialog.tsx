import { useState } from 'react'
import type { FormEvent } from 'react'
import { useLocale } from '../locale'
import Modal from './Modal'
import PinField from './PinField'

export default function PinDialog({ title, action, busy, error, close, submit }: {
  title?: string; action: string; busy: boolean; error?: string; close: () => void
  submit: (pin: string) => void
}) {
  const { t } = useLocale()
  const [pin, setPin] = useState('')
  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !/^[0-9]{4}$/.test(pin)) return
    submit(pin)
    setPin('')
  }
  return <Modal title={title ?? t('enterStaffPin')} close={() => { if (!busy) close() }}>
    <form className="dialog-scroll stack" autoComplete="off" onSubmit={confirm}>
      <PinField value={pin} change={setPin} disabled={busy} initialFocus />
      {error && <p className="error" role="alert">{error}</p>}
      <button disabled={busy || pin.length !== 4}>{action}</button>
    </form>
  </Modal>
}

import type { ChangeEvent } from 'react'
import { useLocale } from '../locale'

const mask = (value: string) => '•'.repeat(value.length)

export default function PinField({ value, change, disabled, initialFocus }: {
  value: string; change: (value: string) => void; disabled?: boolean; initialFocus?: boolean
}) {
  const { t } = useLocale()
  function edit(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const caret = input.selectionStart ?? input.value.length
    // Existing bullets correspond to the retained digits before and after the edit.
    const before = (input.value.slice(0, caret).match(/•/g) ?? []).length
    const after = (input.value.slice(caret).match(/•/g) ?? []).length
    if (before + after > value.length) {
      input.value = mask(value)
      return
    }
    const digits = input.value.replace(/[^0-9]/g, '').slice(0, 4 - before - after)
    const next = value.slice(0, before) + digits + value.slice(value.length - after)
    input.value = mask(next)
    input.setSelectionRange(before + digits.length, before + digits.length)
    change(next)
  }
  return <label>{t('staffPin')}
    <input className="pin-input" type="text" inputMode="numeric" autoComplete="off" autoCorrect="off"
      autoCapitalize="off" spellCheck={false} data-dialog-focus={initialFocus || undefined}
      required minLength={4} maxLength={4} pattern="•{4}" value={mask(value)} disabled={disabled} onChange={edit} />
  </label>
}

import { useLocale } from '../locale'

export default function PinField({ value, change, disabled, initialFocus }: {
  value: string; change: (value: string) => void; disabled?: boolean; initialFocus?: boolean
}) {
  const { t } = useLocale()
  return <label>{t('staffPin')}
    <span className="pin-control">
      {/* Mask the digits visually without triggering the browser's password field behavior. */}
      <input className="pin-input" type="text" inputMode="numeric" autoComplete="off" autoCorrect="off"
        autoCapitalize="off" spellCheck={false} data-dialog-focus={initialFocus || undefined}
        required minLength={4} maxLength={4} pattern="[0-9]{4}" value={value} disabled={disabled}
        onChange={event => change(event.target.value.replace(/[^0-9]/g, '').slice(0, 4))} />
      <span className="pin-mask" aria-hidden="true">{'•'.repeat(value.length)}</span>
    </span>
  </label>
}

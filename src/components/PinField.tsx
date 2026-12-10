import { useLocale } from '../locale'

export default function PinField({ value, change, disabled, initialFocus }: {
  value: string; change: (value: string) => void; disabled?: boolean; initialFocus?: boolean
}) {
  const { t } = useLocale()
  return <label>{t('staffPin')}
    <input className="pin-input" type="password" inputMode="numeric" autoComplete="off" data-dialog-focus={initialFocus || undefined}
      required minLength={4} maxLength={4} pattern="[0-9]{4}" value={value} disabled={disabled}
      onChange={event => change(event.target.value.replace(/[^0-9]/g, '').slice(0, 4))} />
  </label>
}

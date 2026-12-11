import { useLocale } from '../locale'
import Icon from './Icon'

export default function DateField({ label, value, onChange, max, required, disabled }: {
  label: string; value: string; onChange: (value: string) => void
  max?: string; required?: boolean; disabled?: boolean
}) {
  const { date, t } = useLocale()
  return <label className="date-field">
    <span>{label}</span>
    <span className="date-control">
      <span aria-hidden="true">{value ? date(value) : t('chooseDate')}</span>
      <Icon name="calendar" />
      <input aria-label={label} type="date" value={value} max={max} required={required} disabled={disabled}
        onChange={event => onChange(event.target.value)} />
    </span>
  </label>
}

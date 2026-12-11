import type { Language } from '../messages'

const scale = 1_000_000_000n
export const georgiaZone = 'America/New_York'
const businessDayFormat = new Intl.DateTimeFormat('en', {
  timeZone: georgiaZone, year: 'numeric', month: '2-digit', day: '2-digit',
})
const dateTimeOptions = {
  timeZone: georgiaZone, year: '2-digit', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
} as const
const dateTimes = {
  vi: new Intl.DateTimeFormat('vi-VN', {
    timeZone: georgiaZone, year: '2-digit', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }),
  en: new Intl.DateTimeFormat('en-US', dateTimeOptions),
}

export function toFixedUnits(value: string): bigint {
  const [whole, fractional = ''] = value.split('.')
  return BigInt(whole) * scale + BigInt(fractional.padEnd(9, '0'))
}
export function fromFixedUnits(total: bigint): string {
  const fractional = (total % scale).toString().padStart(9, '0').replace(/0+$/, '')
  return (total / scale).toString() + (fractional ? '.' + fractional : '')
}
export function sumQuantities(values: string[]): string {
  return fromFixedUnits(values.reduce((sum, value) => sum + toFixedUnits(value), 0n))
}

export function labelDate(value: string) {
  const [year, month, day] = value.split('-')
  return month + '/' + day + '/' + year
}

export function georgiaDay(at = new Date()) {
  const parts = Object.fromEntries(businessDayFormat.formatToParts(at).map(part => [part.type, part.value]))
  return [parts.year, parts.month, parts.day].join('-')
}

export function localTime(value: string, language: Language) {
  return dateTimes[language].format(new Date(value))
}

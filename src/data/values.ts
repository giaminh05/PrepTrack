const scale = 1_000_000_000n

export function toFixedUnits(value: string): bigint {
  const [whole, fractional = ''] = value.split('.')
  return BigInt(whole) * scale + BigInt(fractional.padEnd(9, '0'))
}
export function sumQuantities(values: string[]): string {
  const total = values.reduce((sum, value) => sum + toFixedUnits(value), 0n)
  const fractional = (total % scale).toString().padStart(9, '0').replace(/0+$/, '')
  return (total / scale).toString() + (fractional ? '.' + fractional : '')
}

const units: Record<string, string> = { each: 'đv', box: 'hộp', bag: 'túi', cup: 'ly', tray: 'khay', container: 'hũ' }
export function unitLabel(unit: string) { return units[unit] ?? unit }
export function quantityLabel(value: string, unit: string) { return value + ' ' + unitLabel(unit) }
export function labelDate(value: string | null) {
  if (!value) return 'Cần kiểm tra'
  const [year, month, day] = value.split('-')
  return month + '/' + day + '/' + year
}
export function localTime(value: string | null, zone: string) {
  return value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: zone }).format(new Date(value)) : 'Chưa kiểm kê'
}

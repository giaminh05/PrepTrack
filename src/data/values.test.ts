import { expect, test } from 'vitest'
import { georgiaDay, labelDate, localTime } from './values'

test('Georgia changes its business day at local midnight in EST and EDT', () => {
  expect(georgiaDay(new Date('2026-12-09T04:59:59Z'))).toBe('2026-12-08')
  expect(georgiaDay(new Date('2026-12-09T05:00:00Z'))).toBe('2026-12-09')
  expect(georgiaDay(new Date('2026-07-09T03:59:59Z'))).toBe('2026-07-08')
  expect(georgiaDay(new Date('2026-07-09T04:00:00Z'))).toBe('2026-07-09')
  expect(localTime('2026-12-09T04:59:00Z', 'en')).toMatch(/12\/8\/26.*11:59\sPM EST/)
  expect(localTime('2026-12-09T04:59:00Z', 'vi')).toMatch(/23:59 EST.*8 thg 12/)
  expect(localTime('2026-07-09T03:59:00Z', 'en')).toMatch(/7\/8\/26.*11:59\sPM EDT/)
  expect(labelDate('2026-12-02')).toBe('12/02/2026')
})

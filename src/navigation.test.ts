import { expect, test } from 'vitest'
import { activeView } from './navigation'

test('a manager notification can link to alerts and unknown views open inventory', () => {
  expect(activeView('?view=alerts')).toBe('alerts')
  expect(activeView('?view=unknown')).toBe('inventory')
})

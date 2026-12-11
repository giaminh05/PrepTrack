export const views = [
  { id: 'inventory' },
  { id: 'count' },
  { id: 'prep' },
  { id: 'transfer' },
  { id: 'alerts' },
] as const
export type View = typeof views[number]['id'] | 'staff'

export function activeView(search: string): View {
  const selected = new URLSearchParams(search).get('view')
  if (selected === 'staff') return selected
  return views.find(view => view.id === selected)?.id ?? 'inventory'
}

export function appRoute(view: View, options: { store?: string; item?: string } = {}) {
  const query = new URLSearchParams({ view })
  if (options.store) query.set('store', options.store)
  if (options.item) query.set('item', options.item)
  return '/?' + query.toString()
}

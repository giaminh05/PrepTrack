export const views = [
  { id: 'inventory', symbol: '▤' },
  { id: 'count', symbol: '☑' },
  { id: 'prep', symbol: '◉' },
  { id: 'transfer', symbol: '⇄' },
  { id: 'alerts', symbol: '◇' },
] as const
export type View = typeof views[number]['id']

export function activeView(search: string): View {
  const selected = new URLSearchParams(search).get('view')
  return views.find(view => view.id === selected)?.id ?? 'inventory'
}

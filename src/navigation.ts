export const views = [
  { id: 'inventory', label: 'Tồn kho', symbol: '▤' },
  { id: 'count', label: 'Kiểm kê', symbol: '☑' },
  { id: 'prep', label: 'Làm mẻ', symbol: '◉' },
  { id: 'transfer', label: 'Giao hàng', symbol: '⇄' },
  { id: 'alerts', label: 'Cảnh báo', symbol: '◇' },
] as const
export type View = typeof views[number]['id']

export function activeView(search: string): View {
  const selected = new URLSearchParams(search).get('view')
  return views.find(view => view.id === selected)?.id ?? 'inventory'
}

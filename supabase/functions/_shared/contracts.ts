export type Quantity = { value: string; unitId: string }
export type Role = 'manager' | 'staff'
export type Store = { id: string; name: string; timezone: string; today: string }
export type Area = { id: string; storeId: string; name: string }
export type Item = { id: string; name: string; category: string; unit: string; units: string[]; prep: boolean; productId?: string | null }
export type Actor = { id: string; name: string; role: Role; stores: string[]; stationStoreId?: string }
export type Staff = Omit<Actor, 'role' | 'stationStoreId'>
export type UserContext = { actor: Actor; staff: Staff[] }
export type JarLabel = {
  id: string
  itemId: string
  itemName: string
  makerName: string
  quantity: Quantity
  preparedOn: string | null
  useBy: string | null
  jarRef: string
  needsReview: boolean
}
export type StockRow = {
  id: string
  itemId: string
  storeId: string
  areaId: string
  jarId: string | null
  quantity: string
  usable: string
  reserved: string
  revision: number
  countedAt: string | null
  label: JarLabel | null
}
export type Inventory = { items: Item[]; stores: Store[]; areas: Area[]; stock: StockRow[]; lowFlags?: { itemId: string; scope: string }[] }
export type ApiResult<T> = { status: 'committed' | 'needs_review'; value: T; actorName?: string }

import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Inventory, UserContext } from '../supabase/functions/_shared/contracts'
import { activeView, views } from './navigation'
import { registerWorker } from './registerWorker'
import { authClient } from './auth/session'
import { invoke, RequestError } from './data/api'
import AlertsPage from './features/alerts/AlertsPage'
import { clearPushEnrollment, disableDevicePush, syncPushActor } from './features/alerts/pushSubscriptions'
import TransferPage from './features/transfer/TransferPage'
import PrepPage from './features/prep/PrepPage'
import CountPage from './features/count/CountPage'
import InventoryPage from './features/inventory/InventoryPage'

function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!authClient) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const response = await authClient.auth.signInWithPassword({
        email: String(data.get('email')).trim(),
        password: String(data.get('password')),
      })
      if (response.error) setError('Đăng nhập chưa thành công. Hãy kiểm tra tài khoản và mật khẩu.')
    } catch {
      setError('Chưa kết nối được. Hãy kiểm tra mạng.')
    } finally { setBusy(false) }
  }
  return <section className="panel sign-in">
    <h1>Đăng nhập</h1>
    <p className="muted">Dùng tài khoản PrepTrack do quản lý cấp.</p>
    <form onSubmit={signIn} className="stack">
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p role="alert" className="error">{error}</p>}
      {!authClient && <p role="status" className="notice">Cần cấu hình kết nối PrepTrack.</p>}
      <button disabled={busy || !authClient}>{busy ? 'Đang đăng nhập' : 'Đăng nhập'}</button>
    </form>
  </section>
}

export default function App() {
  const [update, setUpdate] = useState<(() => void) | null>(null)
  const [session, setSession] = useState<Session | null | undefined>(authClient ? undefined : null)
  const [data, setData] = useState<{ context: UserContext; inventory: Inventory } | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const currentId = session?.user.id
  const view = activeView(location.search)
  const refresh = useCallback(() => setRevision(prev => prev + 1), [])

  useEffect(() => registerWorker(activate => setUpdate(() => activate)), [])
  useEffect(() => {
    if (!authClient) return
    let latest = 0
    const { data: { subscription } } = authClient.auth.onAuthStateChange((_event, value) => {
      const version = ++latest
      void syncPushActor(value?.user.id ?? null).catch(() => undefined).then(() => {
        if (version === latest) setSession(value)
      })
    })
    return () => { latest++; subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    if (!currentId) return
    const controller = new AbortController()
    void Promise.all([
      invoke<UserContext>('read_context', {}, undefined, controller.signal),
      invoke<Inventory>('read_inventory', {}, undefined, controller.signal),
    ]).then(([context, inventory]) => {
      if (controller.signal.aborted) return
      if (context.value.actor.role !== 'manager') void clearPushEnrollment(currentId).catch(() => undefined)
      setError('')
      setData({ context: context.value, inventory: inventory.value })
    }).catch((reason: Error) => {
      if (!controller.signal.aborted) {
        if (reason instanceof RequestError && ['permission', 'auth'].includes(reason.code)) {
          void clearPushEnrollment(currentId).catch(() => undefined)
        }
        setError(reason.message)
      }
    })
    return () => controller.abort()
  }, [currentId, revision])

  const activeData = currentId && data?.context.actor.id === currentId ? data : null
  const allowedStores = activeData?.inventory.stores.filter(store => activeData.context.actor.stores.includes(store.id)) ?? []
  const savedStore = currentId ? localStorage.getItem('preptrack:store:' + currentId) : null
  const store = allowedStores.find(entry => entry.id === (selected ?? savedStore)) ?? allowedStores[0]

  return <div className="app">
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="/"><img src="/icon-192.png" alt="" />PrepTrack</a>
        {currentId ? <div className="account">
          {activeData && <span>{activeData.context.actor.name}</span>}
          <button className="subtle" onClick={() => {
            void disableDevicePush(currentId).catch(() => undefined).then(() => authClient?.auth.signOut({ scope: 'local' })).then(result => {
              const failure = result?.error
              if (failure) setError('Chưa đăng xuất được. Hãy thử lại.')
              else { setData(null); setSelected(null); setError('') }
            })
          }}>Đăng xuất</button>
        </div> : <span className="company">The Bếp</span>}
      </div>
    </header>
    <div className="workspace">
      <nav className="navigation" aria-label="Điều hướng">
        {views.map(item => <a key={item.id} href={`/?view=${item.id}`} aria-current={item.id === view ? 'page' : undefined}>
          <span aria-hidden="true">{item.symbol}</span>{item.label}
        </a>)}
      </nav>
      <main className="main">
        {update && <div className="notice"><span>Đã có bản cập nhật</span><button onClick={update}>Tải lại</button></div>}
        {error && currentId && <div role="alert" className="error"><span>{error}</span> <button className="secondary" onClick={refresh}>Thử lại</button></div>}
        {session === null && <Login />}
        {session === undefined && <p role="status">Đang mở PrepTrack…</p>}
        {currentId && !activeData && !error && <p role="status">Đang tải tồn kho…</p>}
        {activeData && !error && <>
          {store && <label className="store-selector">Chi nhánh thao tác<select value={store.id} onChange={event => {
            setSelected(event.target.value)
            localStorage.setItem('preptrack:store:' + currentId, event.target.value)
          }}>
            {allowedStores.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select></label>}
          {view === 'inventory' ? <InventoryPage inventory={activeData.inventory} refresh={refresh} />
            : view === 'count' && store ? <CountPage key={currentId + ':' + store.id + ':' + store.today} actor={activeData.context.actor} store={store} inventory={activeData.inventory} refresh={refresh} />
            : view === 'prep' && store ? <PrepPage key={currentId + ':' + store.id} context={activeData.context} store={store} inventory={activeData.inventory} refresh={refresh} />
            : view === 'transfer' ? <TransferPage key={currentId} context={activeData.context} inventory={activeData.inventory} refresh={refresh} />
            : <AlertsPage key={currentId} actor={activeData.context.actor} inventory={activeData.inventory} />}
        </>}
      </main>
    </div>
  </div>
}

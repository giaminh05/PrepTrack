import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Inventory, UserContext } from '../supabase/functions/_shared/contracts'
import { activeView, views } from './navigation'
import { registerWorker } from './registerWorker'
import { authClient } from './auth/session'
import { errorKey, invoke, RequestError } from './data/api'
import { georgiaDay } from './data/values'
import { useLocale } from './locale'
import type { MessageKey } from './messages'
import AlertsPage from './features/alerts/AlertsPage'
import { clearPushEnrollment, disableDevicePush, syncPushActor } from './features/alerts/pushSubscriptions'
import TransferPage from './features/transfer/TransferPage'
import PrepPage from './features/prep/PrepPage'
import CountPage from './features/count/CountPage'
import InventoryPage from './features/inventory/InventoryPage'

function Login() {
  const { t } = useLocale()
  const [error, setError] = useState<MessageKey | ''>('')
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
      if (response.error) setError('signInFailed')
    } catch {
      setError('connectionFailed')
    } finally { setBusy(false) }
  }
  return <section className="panel sign-in">
    <h1>{t('signIn')}</h1>
    <p className="muted">{t('accountHelp')}</p>
    <form onSubmit={signIn} className="stack">
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <label>{t('password')}<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p role="alert" className="error">{t(error)}</p>}
      {!authClient && <p role="status" className="notice">{t('setup')}</p>}
      <button disabled={busy || !authClient}>{t(busy ? 'signInBusy' : 'signIn')}</button>
    </form>
  </section>
}

export default function App() {
  const { t, language, setLanguage } = useLocale()
  const [update, setUpdate] = useState<(() => void) | null>(null)
  const [session, setSession] = useState<Session | null | undefined>(authClient ? undefined : null)
  const [data, setData] = useState<{ context: UserContext; inventory: Inventory } | null>(null)
  const [error, setError] = useState<MessageKey | ''>('')
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const currentId = session?.user.id
  const view = activeView(location.search)
  const refresh = useCallback(() => setRevision(prev => prev + 1), [])

  useEffect(() => registerWorker(activate => setUpdate(() => activate)), [])
  useEffect(() => {
    if (!currentId) return
    let day = georgiaDay()
    function checkDay() {
      const today = georgiaDay()
      if (today === day) return
      day = today
      refresh()
    }
    const timer = window.setInterval(checkDay, 30_000)
    window.addEventListener('focus', checkDay)
    document.addEventListener('visibilitychange', checkDay)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', checkDay)
      document.removeEventListener('visibilitychange', checkDay)
    }
  }, [currentId, refresh])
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
          setData(null)
        }
        setError(errorKey(reason))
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
        <div className="language-picker" role="group" aria-label={t('language')}>
          <button type="button" lang="vi" aria-label="Tiếng Việt" aria-pressed={language === 'vi'} onClick={() => setLanguage('vi')}>VI</button>
          <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
        </div>
        {currentId ? <div className="account">
          {activeData && <span>{activeData.context.actor.name}</span>}
          <button className="subtle" onClick={() => {
            void disableDevicePush(currentId).catch(() => undefined).then(() => authClient?.auth.signOut({ scope: 'local' })).then(result => {
              const failure = result?.error
              if (failure) setError('signOutFailed')
              else { setData(null); setSelected(null); setError('') }
            })
          }}>{t('signOut')}</button>
        </div> : <span className="company">The Bếp</span>}
      </div>
    </header>
    <div className="workspace">
      <nav className="navigation" aria-label={t('navigation')}>
        {views.map(item => <a key={item.id} href={`/?view=${item.id}`} aria-current={item.id === view ? 'page' : undefined}>
          <span aria-hidden="true">{item.symbol}</span>{t(item.id)}
        </a>)}
      </nav>
      <main className="main">
        {update && <div className="notice"><span>{t('updated')}</span><button onClick={update}>{t('reload')}</button></div>}
        {error && currentId && <div role="alert" className="error"><span>{t(error)}</span> <button className="secondary" onClick={refresh}>{t('retry')}</button></div>}
        {session === null && <Login />}
        {session === undefined && <p role="status">{t('opening')}</p>}
        {currentId && !activeData && !error && <p role="status">{t('loadingStock')}</p>}
        {activeData && <>
          {store && <div className="store-controls"><label className="store-selector">{t('store')}<select value={store.id} onChange={event => {
            setSelected(event.target.value)
            localStorage.setItem('preptrack:store:' + currentId, event.target.value)
          }}>
            {allowedStores.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select></label><small>{t('georgiaTime')}</small></div>}
          {view === 'inventory' ? <InventoryPage inventory={activeData.inventory} refresh={refresh} />
            : view === 'count' && store ? <CountPage key={currentId + ':' + store.id} actor={activeData.context.actor} store={store} inventory={activeData.inventory} refresh={refresh} />
            : view === 'prep' && store ? <PrepPage key={currentId + ':' + store.id} context={activeData.context} store={store} inventory={activeData.inventory} refresh={refresh} />
            : view === 'transfer' ? <TransferPage key={currentId} context={activeData.context} inventory={activeData.inventory} refresh={refresh} />
            : <AlertsPage key={currentId} actor={activeData.context.actor} inventory={activeData.inventory} />}
        </>}
      </main>
    </div>
  </div>
}

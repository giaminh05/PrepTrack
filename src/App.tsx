import { lazy, startTransition, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Inventory, UserContext } from '../supabase/functions/_shared/contracts'
import { activeView, appRoute, views } from './navigation'
import { registerWorker } from './registerWorker'
import { authClient } from './auth/session'
import { errorKey, invoke, RequestError } from './data/api'
import { georgiaDay } from './data/values'
import { useLocale } from './locale'
import type { MessageKey } from './messages'
import Icon from './components/Icon'
import PageHeading from './components/PageHeading'
import { clearPushEnrollment, disableDevicePush, syncPushActor } from './features/alerts/pushSubscriptions'
import InventoryPage from './features/inventory/InventoryPage'

const CountPage = lazy(() => import('./features/count/CountPage'))
const PrepPage = lazy(() => import('./features/prep/PrepPage'))
const TransferPage = lazy(() => import('./features/transfer/TransferPage'))
const AlertsPage = lazy(() => import('./features/alerts/AlertsPage'))
const StaffPage = lazy(() => import('./features/staff/StaffPage'))
const stockRefreshInterval = 30_000

function Brand({ className = '' }: { className?: string }) {
  return <a className={'brand ' + className} href="/" data-app-link>
    <img src="/icon-192.png" alt="" /><span>PrepTrack</span>
  </a>
}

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
  const [search, setSearch] = useState(() => location.search)
  const lastRead = useRef<{ actorId: string; startedAt: number } | null>(null)
  const focusMain = useRef(false)
  const main = useRef<HTMLElement>(null)
  const currentId = session?.user.id
  const view = activeView(search)
  const refresh = useCallback(() => setRevision(prev => prev + 1), [])
  const refreshIfStale = useCallback(() => {
    const read = lastRead.current
    if (read && read.actorId === currentId && Date.now() - read.startedAt >= stockRefreshInterval) refresh()
  }, [currentId, refresh])

  useEffect(() => {
    function restoreRoute() {
      setSearch(location.search)
      refreshIfStale()
    }
    window.addEventListener('popstate', restoreRoute)
    return () => window.removeEventListener('popstate', restoreRoute)
  }, [refreshIfStale])
  useEffect(() => {
    if (!focusMain.current) return
    focusMain.current = false
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [search])

  function followAppLink(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[data-app-link]') : null
    if (!link || link.target || link.origin !== location.origin || link.pathname !== location.pathname || link.hash) return
    if (!navigator.onLine) return // Let the service worker serve the offline recovery page.
    event.preventDefault()
    if (link.search === location.search) { window.scrollTo(0, 0); return }
    history.pushState(null, '', link.href)
    focusMain.current = true
    startTransition(() => setSearch(link.search))
    refreshIfStale()
  }

  useEffect(() => registerWorker(activate => setUpdate(() => activate)), [])
  useEffect(() => {
    if (!currentId) return
    let day = georgiaDay()
    function checkDay() {
      const today = georgiaDay()
      if (today === day) return false
      day = today
      refresh()
      return true
    }
    function onResume() {
      if (document.visibilityState === 'visible' && !checkDay()) refreshIfStale()
    }
    const timer = window.setInterval(checkDay, stockRefreshInterval)
    window.addEventListener('focus', onResume)
    document.addEventListener('visibilitychange', onResume)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onResume)
      document.removeEventListener('visibilitychange', onResume)
    }
  }, [currentId, refresh, refreshIfStale])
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
    lastRead.current = { actorId: currentId, startedAt: Date.now() }
    void Promise.all([
      invoke<UserContext>('read_context', {}, undefined, controller.signal, currentId),
      invoke<Inventory>('read_inventory', {}, undefined, controller.signal, currentId),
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
  const actor = activeData?.context.actor
  const pinnedStore = actor?.stationStoreId
  const allowedStores = activeData?.inventory.stores.filter(store => activeData.context.actor.stores.includes(store.id)) ?? []
  const savedStore = currentId ? localStorage.getItem('preptrack:store:' + currentId) : null
  const route = new URLSearchParams(search)
  const requestedStore = route.get('store')
  const itemFilter = route.get('item') ?? ''
  const store = allowedStores.find(entry => entry.id === (pinnedStore ?? requestedStore))
    ?? allowedStores.find(entry => entry.id === savedStore) ?? allowedStores[0]

  const storeSelector = store && !pinnedStore && <label className="store-selector">
    <span><Icon name="pin" />{t('store')}</span>
    <select aria-label={t('store')} value={store.id} onChange={event => {
      const next = event.target.value
      const url = new URL(location.href)
      url.searchParams.set('store', next)
      history.replaceState(history.state, '', url)
      setSearch(url.search)
      localStorage.setItem('preptrack:store:' + currentId, next)
    }}>
      {allowedStores.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
    </select>
  </label>

  return <div className="app" onClick={followAppLink}>
    <a className="skip-content" href="#main-content">{t('skipContent')}</a>
    <div className="brand-panel"><Brand /></div>
    <header className="topbar">
      <div className="topbar-inner">
        <Brand className="mobile-brand" />
        {currentId && <div className="topbar-meta">
          {actor && <strong className={pinnedStore ? 'station-name' : 'station-name mobile-actor'}
            title={pinnedStore ? t('storePhone', { store: actor.name }) : actor.name}>{actor.name}</strong>}
          <span className="timezone-chip"><Icon name="time" />{t('georgiaTime')}</span>
        </div>}
        <div className="language-picker" role="group" aria-label={t('language')}>
          <button type="button" lang="vi" aria-label="Tiếng Việt" aria-pressed={language === 'vi'} onClick={() => setLanguage('vi')}>VI</button>
          <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
        </div>
        {currentId ? <div className="account">
          {actor && !pinnedStore && <span className="account-name" title={actor.name}>{actor.name}</span>}
          <button type="button" className="icon-button" aria-label={t('signOut')} title={t('signOut')} onClick={() => {
            void disableDevicePush(currentId).catch(() => undefined).then(() => authClient?.auth.signOut({ scope: 'local' })).then(result => {
              const failure = result?.error
              if (failure) setError('signOutFailed')
              else {
                setData(null)
                setError('')
                if (location.search) { history.replaceState(null, '', '/'); setSearch('') }
              }
            })
          }}><Icon name="exit" /></button>
        </div> : null}
      </div>
    </header>
    <nav className={'navigation' + (pinnedStore ? ' station-navigation' : '')} aria-label={t('navigation')}>
      {views.filter(item => item.id !== 'alerts' || actor?.role === 'manager' || !actor).map(item => <a key={item.id} data-app-link href={appRoute(item.id, {
        store: item.id === 'count' || item.id === 'prep' ? store?.id : undefined,
      })} aria-current={item.id === view ? 'page' : undefined}>
          <Icon name={item.id} /><span>{t(item.id)}</span>
        </a>)}
    </nav>
    <main className={view === 'count' ? 'main count-workspace' : 'main'} id="main-content" tabIndex={-1} ref={main}>
        {update && <div className="notice"><span>{t('updated')}</span><button onClick={update}>{t('reload')}</button></div>}
        {error && currentId && <div role="alert" className="error"><span>{t(error)}</span> <button className="secondary" onClick={refresh}>{t('retry')}</button></div>}
        {session === null && <Login />}
        {session === undefined && <p role="status">{t('opening')}</p>}
        {currentId && !activeData && !error && <p role="status">{t('loadingStock')}</p>}
        {activeData && <>
          <Suspense fallback={<p className="panel" role="status">{t('opening')}</p>}>
            {view === 'inventory' ? <InventoryPage key={search} inventory={activeData.inventory} refresh={refresh}
              workStores={allowedStores} workingStore={store} stationStoreId={pinnedStore} manager={actor?.role === 'manager'} />
              : view === 'count' && store ? <CountPage key={currentId + ':' + store.id + ':' + itemFilter} actor={activeData.context.actor} store={store}
                inventory={activeData.inventory} refresh={refresh} storeSelector={storeSelector} initialFilter={itemFilter} />
              : view === 'prep' && store ? <>
                <PageHeading title={t('prep')} detail={<><Icon name="pin" />{store.name}</>} actions={storeSelector} />
                <PrepPage key={currentId + ':' + store.id} context={activeData.context} store={store}
                  inventory={activeData.inventory} refresh={refresh} />
              </>
              : view === 'transfer' ? <TransferPage key={currentId} context={activeData.context} inventory={activeData.inventory} refresh={refresh} />
              : actor?.role !== 'manager' ? <div className="panel">
                <p>{t('permissionError')}</p>
                <div><a className="button secondary" data-app-link href={appRoute('inventory')}>{t('inventory')}</a></div>
              </div>
              : view === 'staff' ? <StaffPage key={actor.id} managerId={actor.id} refresh={refresh} />
              : <AlertsPage key={currentId} actor={actor} inventory={activeData.inventory} />}
          </Suspense>
        </>}
    </main>
  </div>
}

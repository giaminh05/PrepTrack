import { useEffect, useState } from 'react'
import { activeView, views } from './navigation'
import { registerWorker } from './registerWorker'

export default function App() {
  const [update, setUpdate] = useState<(() => void) | null>(null)
  const view = activeView(location.search)
  useEffect(() => registerWorker(activate => setUpdate(() => activate)), [])
  return <div className="app">
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="/"><img src="/icon-192.png" alt="" />PrepTrack</a>
        <span className="company">The Bếp</span>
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
        <h1>{views.find(item => item.id === view)?.label}</h1>
      </main>
    </div>
  </div>
}

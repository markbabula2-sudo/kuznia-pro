import { useEffect, useState } from 'react'
import { api } from './api'
import { btnGhost } from './ui'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Bookings from './pages/Bookings'
import Catalog from './pages/Catalog'
import Clients from './pages/Clients'

const TABS = [
  ['dashboard', 'Огляд'],
  ['bookings', 'Записи'],
  ['catalog', 'Каталог'],
  ['clients', 'Клієнти'],
] as const
type Tab = (typeof TABS)[number][0]

export default function App() {
  const [auth, setAuth] = useState<'loading' | 'in' | 'out'>('loading')
  const [tab, setTab] = useState<Tab>(() => {
    const h = location.hash.slice(1)
    return TABS.some((t) => t[0] === h) ? (h as Tab) : 'dashboard'
  })

  useEffect(() => {
    api('/auth/me').then(() => setAuth('in')).catch(() => setAuth('out'))
    const out = () => setAuth('out')
    window.addEventListener('unauthorized', out)
    return () => window.removeEventListener('unauthorized', out)
  }, [])
  useEffect(() => {
    location.hash = tab
  }, [tab])

  if (auth === 'loading') return <p className="p-10 text-center text-bone/70">Завантаження...</p>
  if (auth === 'out') return <Login onDone={() => setAuth('in')} />

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    setAuth('out')
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-4 py-5">
        <div className="flex items-center gap-3">
          <div className="pole h-7 w-2 rounded-full" aria-hidden="true" />
          <span className="font-display text-2xl">Кузня Pro</span>
        </div>
        <nav className="flex flex-wrap gap-1" aria-label="Розділи">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={`rounded-md px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-brass ${
                tab === id ? 'bg-brass font-semibold text-deep' : 'hover:text-brass'
              }`}
            >
              {label}
            </button>
          ))}
          <button onClick={logout} className={`${btnGhost} ml-2`}>Вийти</button>
        </nav>
      </header>
      <main>
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'bookings' && <Bookings />}
        {tab === 'catalog' && <Catalog />}
        {tab === 'clients' && <Clients />}
      </main>
    </div>
  )
}

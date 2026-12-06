import { FormEvent, useState } from 'react'
import { api } from '../api'
import { btn, input } from '../ui'

export default function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/auth/login', { method: 'POST', body: { email, password } })
      onDone()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-bone/15 bg-panel p-7">
        <div className="pole h-1.5 w-16 rounded-full" aria-hidden="true" />
        <h1 className="font-display text-3xl">Кузня Pro</h1>
        <label className="block text-sm">Email
          <input className={`${input} mt-1`} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="block text-sm">Пароль
          <input className={`${input} mt-1`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <button className={`${btn} w-full`} disabled={busy}>{busy ? 'Входимо...' : 'Увійти'}</button>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      </form>
    </main>
  )
}

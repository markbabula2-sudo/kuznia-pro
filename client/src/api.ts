import { useEffect, useState } from 'react'

const API = import.meta.env.VITE_API_URL ?? ''

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API}/api${path}`, {
    method: opts.method ?? 'GET',
    credentials: 'include',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login')) window.dispatchEvent(new Event('unauthorized'))
    const msg = Array.isArray(data?.message) ? data.message.join(', ') : data?.message
    throw new ApiError(res.status, msg ?? 'Помилка запиту')
  }
  return data as T
}

/** Завантаження даних із простим станом loading/error і ручним reload. */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!path) return
    let stale = false
    setLoading(true)
    setError('')
    api<T>(path)
      .then((d) => !stale && setData(d))
      .catch((e: Error) => !stale && setError(e.message))
      .finally(() => !stale && setLoading(false))
    return () => {
      stale = true
    }
  }, [path, tick])

  return { data, error, loading, reload: () => setTick((t) => t + 1) }
}

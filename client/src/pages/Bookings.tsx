import { useState } from 'react'
import { api, useLoad } from '../api'
import { btnGhost, card, input } from '../ui'

interface Row { id: number; status: string; clientName: string; clientPhone: string; time: string; master: string; service: string }

const STATUS: Record<string, string> = { booked: 'Активний', cancelled: 'Скасовано', done: 'Виконано' }
const iso = (d: Date) => d.toLocaleDateString('sv-SE')
const shift = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + n)
  return iso(d)
}

export default function Bookings() {
  const [date, setDate] = useState(iso(new Date()))
  const { data, error, loading, reload } = useLoad<Row[]>(`/bookings?date=${date}`)
  const [confirm, setConfirm] = useState<number | null>(null)
  const [err, setErr] = useState('')

  async function cancel(id: number) {
    setErr('')
    try {
      await api(`/bookings/${id}/cancel`, { method: 'PATCH' })
      setConfirm(null)
      reload()
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl">Записи</h1>
        <div className="flex items-center gap-2">
          <button className={btnGhost} onClick={() => setDate(shift(date, -1))} aria-label="Попередній день">«</button>
          <input type="date" className={`${input} w-auto`} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <button className={btnGhost} onClick={() => setDate(shift(date, 1))} aria-label="Наступний день">»</button>
        </div>
      </div>
      {(error || err) && <p role="alert" className="text-red-300">{error || err}</p>}
      {loading && !data && <p className="text-bone/70">Завантаження...</p>}
      {data && !data.length && <p className={`${card} text-bone/70`}>На цей день записів немає.</p>}
      <ul className="space-y-3">
        {data?.map((r) => (
          <li key={r.id} className={`${card} flex flex-wrap items-center justify-between gap-3 ${r.status === 'cancelled' ? 'opacity-60' : ''}`}>
            <div className="flex items-center gap-4">
              <p className="font-display text-2xl text-brass">{r.time}</p>
              <div>
                <p>{r.service}, {r.master}</p>
                <p className="text-sm text-bone/70">{r.clientName}, {r.clientPhone}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm">{STATUS[r.status] ?? r.status}</span>
              {r.status === 'booked' && (confirm === r.id ? (
                <>
                  <button className={btnGhost} onClick={() => cancel(r.id)}>Так, скасувати</button>
                  <button className={btnGhost} onClick={() => setConfirm(null)}>Ні</button>
                </>
              ) : (
                <button className={btnGhost} onClick={() => setConfirm(r.id)}>Скасувати</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

import { FormEvent, useState } from 'react'
import { api, useLoad } from '../api'
import { btn, btnGhost, card, input, money } from '../ui'

interface Service { id: number; name: string; durationMin: number; priceCents: number; active: boolean }
interface Hour { weekday: number; start: string; end: string }
interface Master { id: number; name: string; active: boolean; hours: Hour[] }
interface Day { on: boolean; start: string; end: string }

const ORDER = [1, 2, 3, 4, 5, 6, 0]
const NAMES: Record<number, string> = { 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт', 6: 'Сб', 0: 'Нд' }

function ServiceRow({ s, onChange }: { s: Service; onChange: () => void }) {
  const [name, setName] = useState(s.name)
  const [dur, setDur] = useState(s.durationMin)
  const [price, setPrice] = useState(s.priceCents / 100)
  const [err, setErr] = useState('')
  const dirty = name !== s.name || dur !== s.durationMin || Math.round(price * 100) !== s.priceCents

  async function patch(body: object) {
    setErr('')
    try {
      await api(`/admin/services/${s.id}`, { method: 'PATCH', body })
      onChange()
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <li className={`grid items-center gap-2 border-b border-bone/10 py-3 sm:grid-cols-[1fr_90px_110px_auto] ${s.active ? '' : 'opacity-50'}`}>
      <input className={input} value={name} onChange={(e) => setName(e.target.value)} aria-label="Назва" />
      <input className={input} type="number" min={5} step={5} value={dur} onChange={(e) => setDur(+e.target.value)} aria-label="Тривалість, хв" />
      <input className={input} type="number" min={0} value={price} onChange={(e) => setPrice(+e.target.value)} aria-label="Ціна, грн" />
      <div className="flex gap-2">
        <button className={btnGhost} disabled={!dirty} onClick={() => patch({ name, durationMin: dur, priceCents: Math.round(price * 100) })}>Зберегти</button>
        <button className={btnGhost} onClick={() => patch({ active: !s.active })}>{s.active ? 'Вимкнути' : 'Увімкнути'}</button>
      </div>
      {err && <p role="alert" className="text-sm text-red-300 sm:col-span-4">{err}</p>}
    </li>
  )
}

function HoursEditor({ master, onSaved }: { master: Master; onSaved: () => void }) {
  const [days, setDays] = useState<Record<number, Day>>(() =>
    Object.fromEntries(ORDER.map((w) => {
      const h = master.hours.find((x) => x.weekday === w)
      return [w, { on: !!h, start: h?.start ?? '10:00', end: h?.end ?? '20:00' }]
    }))
  )
  const [msg, setMsg] = useState('')
  const set = (w: number, p: Partial<Day>) => setDays((d) => ({ ...d, [w]: { ...d[w], ...p } }))

  async function save() {
    setMsg('')
    try {
      const hours = ORDER.filter((w) => days[w].on).map((w) => ({ weekday: w, start: days[w].start, end: days[w].end }))
      await api(`/masters/${master.id}/hours`, { method: 'PUT', body: { hours } })
      setMsg('Збережено')
      onSaved()
    } catch (e) {
      setMsg((e as Error).message)
    }
  }

  return (
    <div className="mt-4 space-y-2">
      {ORDER.map((w) => (
        <div key={w} className="flex items-center gap-3">
          <label className="flex w-16 items-center gap-2"><input type="checkbox" checked={days[w].on} onChange={(e) => set(w, { on: e.target.checked })} />{NAMES[w]}</label>
          <input type="time" step={1800} className={`${input} w-auto`} disabled={!days[w].on} value={days[w].start} onChange={(e) => set(w, { start: e.target.value })} aria-label={`${NAMES[w]} початок`} />
          <span>до</span>
          <input type="time" step={1800} className={`${input} w-auto`} disabled={!days[w].on} value={days[w].end} onChange={(e) => set(w, { end: e.target.value })} aria-label={`${NAMES[w]} кінець`} />
        </div>
      ))}
      <div className="flex items-center gap-3 pt-2"><button className={btn} onClick={save}>Зберегти графік</button><span role="status" className="text-sm text-bone/70">{msg}</span></div>
    </div>
  )
}

export default function Catalog() {
  const services = useLoad<Service[]>('/admin/services')
  const masters = useLoad<Master[]>('/admin/masters')
  const [openId, setOpenId] = useState<number | null>(null)
  const [sf, setSf] = useState({ name: '', dur: 45, price: 500 })
  const [mName, setMName] = useState('')
  const [err, setErr] = useState('')

  async function run(fn: () => Promise<unknown>, done: () => void) {
    setErr('')
    try {
      await fn()
      done()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const addService = (e: FormEvent) => {
    e.preventDefault()
    run(() => api('/services', { method: 'POST', body: { name: sf.name, durationMin: sf.dur, priceCents: Math.round(sf.price * 100) } }), () => {
      setSf({ name: '', dur: 45, price: 500 })
      services.reload()
    })
  }
  const addMaster = (e: FormEvent) => {
    e.preventDefault()
    run(() => api('/masters', { method: 'POST', body: { name: mName } }), () => {
      setMName('')
      masters.reload()
    })
  }

  return (
    <section className="space-y-8">
      <h1 className="font-display text-3xl">Каталог</h1>
      {(err || services.error || masters.error) && <p role="alert" className="text-red-300">{err || services.error || masters.error}</p>}

      <div className={card}>
        <h2 className="mb-2 text-xl">Послуги</h2>
        <p className="text-sm text-bone/60">Назва, тривалість у хвилинах, ціна в гривнях. Нові ціни діють для наступних записів.</p>
        <ul className="mt-3">{services.data?.map((s) => <ServiceRow key={`${s.id}-${s.name}-${s.priceCents}-${s.durationMin}`} s={s} onChange={services.reload} />)}</ul>
        <form onSubmit={addService} className="mt-4 grid gap-2 sm:grid-cols-[1fr_90px_110px_auto]">
          <input className={input} placeholder="Нова послуга" value={sf.name} onChange={(e) => setSf({ ...sf, name: e.target.value })} required minLength={2} />
          <input className={input} type="number" min={5} step={5} value={sf.dur} onChange={(e) => setSf({ ...sf, dur: +e.target.value })} aria-label="Тривалість, хв" />
          <input className={input} type="number" min={0} value={sf.price} onChange={(e) => setSf({ ...sf, price: +e.target.value })} aria-label="Ціна, грн" />
          <button className={btn}>Додати</button>
        </form>
      </div>

      <div className={card}>
        <h2 className="mb-3 text-xl">Майстри</h2>
        <ul className="space-y-2">
          {masters.data?.map((m) => (
            <li key={m.id} className={`rounded-lg border border-bone/10 p-3 ${m.active ? '' : 'opacity-50'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-lg">{m.name}</span>
                <div className="flex gap-2">
                  <button className={btnGhost} onClick={() => setOpenId(openId === m.id ? null : m.id)} aria-expanded={openId === m.id}>Графік</button>
                  <button className={btnGhost} onClick={() => run(() => api(`/admin/masters/${m.id}`, { method: 'PATCH', body: { active: !m.active } }), masters.reload)}>{m.active ? 'Вимкнути' : 'Увімкнути'}</button>
                </div>
              </div>
              {openId === m.id && <HoursEditor key={m.id} master={m} onSaved={masters.reload} />}
            </li>
          ))}
        </ul>
        <form onSubmit={addMaster} className="mt-4 flex gap-2">
          <input className={input} placeholder="Імʼя нового майстра" value={mName} onChange={(e) => setMName(e.target.value)} required minLength={2} />
          <button className={btn}>Додати</button>
        </form>
        <p className="mt-3 text-sm text-bone/60">Новий майстер зʼявиться для запису лише після того, як ви задасте графік роботи. Приклад ціни: {money(50000)}.</p>
      </div>
    </section>
  )
}

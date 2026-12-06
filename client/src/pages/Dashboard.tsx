import { useState } from 'react'
import { useLoad } from '../api'
import { btnGhost, card, money } from '../ui'

interface Stats {
  days: number
  revenue: number
  visits: number
  cancelled: number
  upcoming: number
  byDay: { date: string; count: number; revenue: number }[]
  byMaster: { name: string; count: number; revenue: number }[]
  byService: { name: string; count: number; revenue: number }[]
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className={card}>
      <p className="text-sm text-bone/70">{label}</p>
      <p className="mt-2 font-display text-3xl text-brass">{value}</p>
    </div>
  )
}

function BarChart({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const gap = 3
  const bw = (600 - gap * (data.length - 1)) / Math.max(1, data.length)
  return (
    <svg viewBox="0 0 600 160" className="w-full" role="img" aria-label="Кількість записів по днях">
      {data.map((d, i) => {
        const h = (d.value / max) * 120
        return (
          <rect key={d.label} x={i * (bw + gap)} y={130 - h} width={bw} height={Math.max(h, 1)} rx={2} fill="#c9a24b">
            <title>{`${d.label}: ${d.value}`}</title>
          </rect>
        )
      })}
      <text x="0" y="152" fontSize="11" fill="#efeae0" opacity=".6">{data[0]?.label.slice(5)}</text>
      <text x="600" y="152" fontSize="11" fill="#efeae0" opacity=".6" textAnchor="end">{data.at(-1)?.label.slice(5)}</text>
      <text x="0" y="10" fontSize="11" fill="#efeae0" opacity=".6">макс. {max}</text>
    </svg>
  )
}

function HBars({ items, fmt }: { items: { name: string; value: number }[]; fmt: (n: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.name}>
          <div className="flex justify-between text-sm"><span>{i.name}</span><span className="text-bone/70">{fmt(i.value)}</span></div>
          <div className="mt-1 h-2 rounded bg-deep"><div className="h-2 rounded bg-brass" style={{ width: `${(i.value / max) * 100}%` }} /></div>
        </li>
      ))}
      {!items.length && <li className="text-sm text-bone/60">Даних поки немає.</li>}
    </ul>
  )
}

export default function Dashboard() {
  const [days, setDays] = useState(30)
  const { data, error, loading } = useLoad<Stats>(`/admin/stats?days=${days}`)
  const total = data ? data.cancelled + data.visits + data.upcoming : 0
  const rate = data && total ? Math.round((data.cancelled / total) * 100) : 0

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl">Огляд</h1>
        <div className="flex gap-1" role="group" aria-label="Період">
          {[7, 30, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} aria-pressed={days === d}
              className={`${btnGhost} ${days === d ? 'border-brass text-brass' : ''}`}>{d} дн.</button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {loading && !data && <p className="text-bone/70">Завантаження...</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi label="Виручка" value={money(data.revenue)} />
            <Kpi label="Візити" value={String(data.visits)} />
            <Kpi label="Скасування" value={`${rate}%`} />
            <Kpi label="Попереду записів" value={String(data.upcoming)} />
          </div>
          <div className={card}>
            <h2 className="mb-3 text-lg">Записи по днях</h2>
            <BarChart data={data.byDay.map((d) => ({ label: d.date, value: d.count }))} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className={card}>
              <h2 className="mb-4 text-lg">Виручка по майстрах</h2>
              <HBars items={data.byMaster.map((m) => ({ name: m.name, value: m.revenue }))} fmt={money} />
            </div>
            <div className={card}>
              <h2 className="mb-4 text-lg">Популярні послуги</h2>
              <HBars items={data.byService.map((s) => ({ name: s.name, value: s.count }))} fmt={(n) => `${n} зап.`} />
            </div>
          </div>
        </>
      )}
    </section>
  )
}

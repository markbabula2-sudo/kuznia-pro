import { useState } from 'react'
import { useLoad } from '../api'
import { card, input, money } from '../ui'

interface Client { phone: string; name: string; visits: number; spent: number; last: string | null }

export default function Clients() {
  const { data, error, loading } = useLoad<Client[]>('/admin/clients')
  const [q, setQ] = useState('')
  const rows = data?.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl">Клієнти</h1>
        <input className={`${input} max-w-xs`} placeholder="Пошук за імʼям чи номером" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Пошук" />
      </div>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {loading && !data && <p className="text-bone/70">Завантаження...</p>}
      {rows && !rows.length && <p className={`${card} text-bone/70`}>Клієнтів не знайдено.</p>}
      {!!rows?.length && (
        <div className={`${card} overflow-x-auto p-0`}>
          <table className="w-full min-w-[560px] text-left">
            <thead className="text-sm text-bone/60">
              <tr><th className="p-4 font-normal">Клієнт</th><th className="p-4 font-normal">Телефон</th><th className="p-4 font-normal">Візити</th><th className="p-4 font-normal">Витрачено</th><th className="p-4 font-normal">Останній запис</th></tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.phone} className="border-t border-bone/10">
                  <td className="p-4">{c.name}</td><td className="p-4">{c.phone}</td><td className="p-4">{c.visits}</td><td className="p-4">{money(c.spent)}</td><td className="p-4">{c.last ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

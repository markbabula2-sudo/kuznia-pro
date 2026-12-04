import { cb, parseSlot, RX } from './callbacks'

describe('callbacks', () => {
  it('кодує й розбирає слот без втрат', () => {
    const m = cb.slot(1, 2, '2026-12-10', '10:30').match(RX.slot)!
    expect(parseSlot(m)).toEqual({ serviceId: 1, masterId: 2, date: '2026-12-10', time: '10:30' })
  })

  it('відхиляє некоректні дані', () => {
    expect('t:1:2:bad:1030'.match(RX.slot)).toBeNull()
    expect('s:abc'.match(RX.service)).toBeNull()
  })

  it('вкладається в ліміт Telegram у 64 байти', () => {
    expect(Buffer.byteLength(cb.slot(99999, 99999, '2026-12-10', '19:30'))).toBeLessThanOrEqual(64)
  })
})

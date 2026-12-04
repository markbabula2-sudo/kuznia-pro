import { computeSlots, toHHMM } from './slots.util'

const base = { workStart: 600, workEnd: 720, duration: 60 } // 10:00-12:00

describe('computeSlots', () => {
  it('повертає всі слоти для вільного дня', () => {
    expect(computeSlots({ ...base, busy: [] }).map(toHHMM)).toEqual(['10:00', '10:30', '11:00'])
  })

  it('виключає слоти, що перетинаються із записом', () => {
    const busy = [{ start: 630, end: 690 }] // 10:30-11:30
    expect(computeSlots({ ...base, busy }).map(toHHMM)).toEqual([])
  })

  it('дозволяє слот одразу після запису', () => {
    const busy = [{ start: 600, end: 660 }] // 10:00-11:00
    expect(computeSlots({ ...base, busy }).map(toHHMM)).toEqual(['11:00'])
  })

  it('не пропонує слот, що виходить за кінець робочого дня', () => {
    expect(computeSlots({ ...base, duration: 90, busy: [] }).map(toHHMM)).toEqual(['10:00', '10:30'])
  })

  it('ігнорує час до minStart', () => {
    expect(computeSlots({ ...base, busy: [], minStart: 630 }).map(toHHMM)).toEqual(['10:30', '11:00'])
  })
})

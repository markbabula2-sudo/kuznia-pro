export interface Interval {
  start: number // хвилини від початку доби
  end: number
}

export interface SlotOptions {
  workStart: number
  workEnd: number
  duration: number
  busy: Interval[]
  step?: number
  minStart?: number
}

/** Чиста функція: повертає початки вільних слотів у хвилинах від опівночі. */
export function computeSlots(o: SlotOptions): number[] {
  const step = o.step ?? 30
  const slots: number[] = []
  for (let t = o.workStart; t + o.duration <= o.workEnd; t += step) {
    if (o.minStart !== undefined && t < o.minStart) continue
    const end = t + o.duration
    if (o.busy.every((b) => end <= b.start || t >= b.end)) slots.push(t)
  }
  return slots
}

export const toHHMM = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

import { timingSafeEqual } from 'crypto'

/** Порівняння секретів за сталий час, щоб не витікала довжина збігу. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

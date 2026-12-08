import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Pool } from 'pg'
import { computeSlots, toHHMM } from '../common/slots.util'
import { PG } from '../db/db.module'

export interface NewBooking {
  masterId: number
  serviceId: number
  date: string
  time: string
  clientName: string
  clientPhone: string
  telegramId?: number
}

const MIN = (col: string, tz = '') =>
  `(EXTRACT(HOUR FROM ${col}${tz})*60 + EXTRACT(MINUTE FROM ${col}${tz}))::int`

@Injectable()
export class BookingsService {
  private readonly tz = process.env.SHOP_TIMEZONE || 'Europe/Kyiv'
  constructor(@Inject(PG) private readonly pool: Pool) {}

  async availability(date: string, serviceId: number, masterId: number) {
    const svc = await this.pool.query('SELECT duration_min FROM services WHERE id = $1 AND active', [serviceId])
    if (!svc.rowCount) throw new NotFoundException('Послугу не знайдено')
    const master = await this.pool.query('SELECT 1 FROM masters WHERE id = $1 AND active', [masterId])
    if (!master.rowCount) throw new NotFoundException('Майстра не знайдено')

    const now = (
      await this.pool.query(
        `SELECT ($1::date < (now() AT TIME ZONE $2)::date) AS past,
                ($1::date = (now() AT TIME ZONE $2)::date) AS today,
                ${MIN('(now() AT TIME ZONE $2)')} AS m`,
        [date, this.tz]
      )
    ).rows[0]
    if (now.past) return { date, slots: [] as string[] }

    const wh = await this.pool.query(
      `SELECT ${MIN('start_time')} AS s, ${MIN('end_time')} AS e
       FROM working_hours WHERE master_id = $1 AND weekday = EXTRACT(DOW FROM $2::date)::int`,
      [masterId, date]
    )
    if (!wh.rowCount) return { date, slots: [] as string[] }

    const busy = await this.pool.query(
      `SELECT ${MIN('(starts_at AT TIME ZONE $3)')} AS start, ${MIN('(ends_at AT TIME ZONE $3)')} AS "end"
       FROM bookings
       WHERE master_id = $1 AND status = 'booked' AND (starts_at AT TIME ZONE $3)::date = $2::date`,
      [masterId, date, this.tz]
    )

    const minutes = computeSlots({
      workStart: wh.rows[0].s,
      workEnd: wh.rows[0].e,
      duration: svc.rows[0].duration_min,
      busy: busy.rows,
      minStart: now.today ? now.m + 30 : undefined,
    })
    return { date, slots: minutes.map(toHHMM) }
  }

  async create(b: NewBooking) {
    const { slots } = await this.availability(b.date, b.serviceId, b.masterId)
    if (!slots.includes(b.time)) throw new ConflictException('Цей час недоступний')
    const svcRow = (await this.pool.query('SELECT duration_min, price_cents FROM services WHERE id = $1', [b.serviceId])).rows[0]
    try {
      const { rows } = await this.pool.query(
        `INSERT INTO bookings (master_id, service_id, client_name, client_phone, telegram_id, starts_at, ends_at, price_cents)
         VALUES ($1,$2,$3,$4,$5,
                 ($6::date + $7::time) AT TIME ZONE $8,
                 ($6::date + $7::time) AT TIME ZONE $8 + make_interval(mins => $9::int), $10)
         RETURNING id, starts_at AS "startsAt", ends_at AS "endsAt"`,
        [b.masterId, b.serviceId, b.clientName.trim(), b.clientPhone.trim(), b.telegramId ?? null, b.date, b.time, this.tz, svcRow.duration_min, svcRow.price_cents]
      )
      return rows[0]
    } catch (e: any) {
      if (e.code === '23P01') throw new ConflictException('Цей час щойно зайняли, оберіть інший')
      throw e
    }
  }

  async listByDate(date: string) {
    const { rows } = await this.pool.query(
      `SELECT b.id, b.status, b.client_name AS "clientName", b.client_phone AS "clientPhone",
              to_char(b.starts_at AT TIME ZONE $2, 'HH24:MI') AS time, m.name AS master, s.name AS service
       FROM bookings b JOIN masters m ON m.id = b.master_id JOIN services s ON s.id = b.service_id
       WHERE (b.starts_at AT TIME ZONE $2)::date = $1::date ORDER BY b.starts_at`,
      [date, this.tz]
    )
    return rows
  }

  async cancel(id: number) {
    const { rowCount } = await this.pool.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1 AND status = 'booked'",
      [id]
    )
    if (!rowCount) throw new NotFoundException('Активний запис не знайдено')
    return { ok: true }
  }

  async listUpcomingByTelegram(telegramId: number) {
    const { rows } = await this.pool.query(
      `SELECT b.id, to_char(b.starts_at AT TIME ZONE $2, 'DD.MM HH24:MI') AS at, m.name AS master, s.name AS service
       FROM bookings b JOIN masters m ON m.id = b.master_id JOIN services s ON s.id = b.service_id
       WHERE b.telegram_id = $1 AND b.status = 'booked' AND b.starts_at > now()
       ORDER BY b.starts_at LIMIT 10`,
      [telegramId, this.tz]
    )
    return rows as { id: number; at: string; master: string; service: string }[]
  }

  /** Клієнт може скасувати лише власний майбутній запис. */
  async cancelOwn(id: number, telegramId: number) {
    const { rowCount } = await this.pool.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1 AND telegram_id = $2 AND status = 'booked' AND starts_at > now()",
      [id, telegramId]
    )
    return !!rowCount
  }
}

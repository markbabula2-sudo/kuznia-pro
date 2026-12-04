import { Inject, Injectable } from '@nestjs/common'
import { Pool } from 'pg'
import { PG } from '../db/db.module'
import { BotService } from './bot.service'

@Injectable()
export class RemindersService {
  private readonly tz = process.env.SHOP_TIMEZONE || 'Europe/Kyiv'
  constructor(@Inject(PG) private readonly pool: Pool, private readonly bot: BotService) {}

  // Прапорець ставиться в тому ж запиті, що вибирає записи (SKIP LOCKED): два одночасні виклики не дублюють нагадування
  private due(flag: 'reminded_24h' | 'reminded_1h', cond: string) {
    return this.pool.query(
      `WITH due AS (
         UPDATE bookings SET ${flag} = true WHERE id IN (
           SELECT id FROM bookings
           WHERE status = 'booked' AND telegram_id IS NOT NULL AND ${flag} = false AND ${cond}
           FOR UPDATE SKIP LOCKED)
         RETURNING telegram_id, master_id, service_id, starts_at)
       SELECT d.telegram_id, to_char(d.starts_at AT TIME ZONE $1, 'DD.MM HH24:MI') AS at, m.name AS master, s.name AS service
       FROM due d JOIN masters m ON m.id = d.master_id JOIN services s ON s.id = d.service_id`,
      [this.tz]
    )
  }

  async run() {
    // 24 години: лише якщо запис створено заздалегідь, щоб не писати «завтра» одразу після запису
    const day = await this.due(
      'reminded_24h',
      "starts_at > now() + interval '2 hours' AND starts_at <= now() + interval '24 hours' AND created_at < starts_at - interval '25 hours'"
    )
    const hour = await this.due('reminded_1h', "starts_at > now() AND starts_at <= now() + interval '1 hour'")
    for (const r of day.rows) await this.bot.send(r.telegram_id, `Нагадування: завтра ${r.at}, ${r.service}, майстер ${r.master}.`)
    for (const r of hour.rows) await this.bot.send(r.telegram_id, `Через годину візит: ${r.at}, ${r.service}, майстер ${r.master}. Чекаємо на вас!`)
    return { day: day.rowCount, hour: hour.rowCount }
  }
}

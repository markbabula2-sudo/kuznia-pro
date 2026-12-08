import { Body, Controller, Get, Inject, NotFoundException, Param, ParseIntPipe, Patch, Query, UseGuards } from '@nestjs/common'
import { Type } from 'class-transformer'
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator'
import { Pool } from 'pg'
import { AuthGuard } from '../auth/auth.guard'
import { PG } from '../db/db.module'

class StatsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @IsIn([7, 30, 90]) days?: number
}
class PatchMasterDto {
  @IsOptional() @IsString() @Length(2, 60) name?: string
  @IsOptional() @IsBoolean() active?: boolean
}
class PatchServiceDto {
  @IsOptional() @IsString() @Length(2, 80) name?: string
  @IsOptional() @IsInt() @Min(5) @Max(480) durationMin?: number
  @IsOptional() @IsInt() @Min(0) priceCents?: number
  @IsOptional() @IsBoolean() active?: boolean
}

@Controller('admin')
@UseGuards(AuthGuard)
export class AdminController {
  private readonly tz = process.env.SHOP_TIMEZONE || 'Europe/Kyiv'
  constructor(@Inject(PG) private readonly pool: Pool) {}

  @Get('stats')
  async stats(@Query() q: StatsQueryDto) {
    const days = q.days ?? 30
    const p = [this.tz, days]
    const win = '(b.starts_at AT TIME ZONE $1)::date >= (now() AT TIME ZONE $1)::date - ($2::int - 1)'
    const [totals, byDay, byMaster, byService] = await Promise.all([
      this.pool.query(
        `SELECT COALESCE(SUM(price_cents) FILTER (WHERE status <> 'cancelled' AND starts_at < now()), 0)::int AS revenue,
                COUNT(*) FILTER (WHERE status <> 'cancelled' AND starts_at < now())::int AS visits,
                COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
                COUNT(*) FILTER (WHERE status = 'booked' AND starts_at >= now())::int AS upcoming
         FROM bookings b WHERE ${win}`,
        p
      ),
      this.pool.query(
        `SELECT to_char(d, 'YYYY-MM-DD') AS date, COALESCE(c.n, 0)::int AS count, COALESCE(c.rev, 0)::int AS revenue
         FROM generate_series((now() AT TIME ZONE $1)::date - ($2::int - 1), (now() AT TIME ZONE $1)::date, interval '1 day') d
         LEFT JOIN (
           SELECT (b.starts_at AT TIME ZONE $1)::date AS day, COUNT(*) AS n, SUM(b.price_cents) AS rev
           FROM bookings b WHERE b.status <> 'cancelled' AND ${win} GROUP BY 1
         ) c ON c.day = d::date ORDER BY d`,
        p
      ),
      this.pool.query(
        `SELECT m.name, COUNT(*)::int AS count, COALESCE(SUM(b.price_cents), 0)::int AS revenue
         FROM bookings b JOIN masters m ON m.id = b.master_id
         WHERE b.status <> 'cancelled' AND b.starts_at < now() AND ${win} GROUP BY m.name ORDER BY revenue DESC`,
        p
      ),
      this.pool.query(
        `SELECT s.name, COUNT(*)::int AS count, COALESCE(SUM(b.price_cents), 0)::int AS revenue
         FROM bookings b JOIN services s ON s.id = b.service_id
         WHERE b.status <> 'cancelled' AND b.starts_at < now() AND ${win} GROUP BY s.name ORDER BY count DESC LIMIT 6`,
        p
      ),
    ])
    return { days, ...totals.rows[0], byDay: byDay.rows, byMaster: byMaster.rows, byService: byService.rows }
  }

  @Get('clients')
  async clients() {
    const { rows } = await this.pool.query(
      `SELECT client_phone AS phone,
              (array_agg(client_name ORDER BY starts_at DESC))[1] AS name,
              COUNT(*) FILTER (WHERE status <> 'cancelled')::int AS visits,
              COALESCE(SUM(price_cents) FILTER (WHERE status <> 'cancelled' AND starts_at < now()), 0)::int AS spent,
              to_char(MAX(starts_at) FILTER (WHERE status <> 'cancelled') AT TIME ZONE $1, 'DD.MM.YYYY') AS last
       FROM bookings GROUP BY client_phone ORDER BY MAX(starts_at) DESC LIMIT 500`,
      [this.tz]
    )
    return rows
  }

  @Get('masters')
  async masters() {
    const { rows } = await this.pool.query(
      `SELECT m.id, m.name, m.active,
              COALESCE(json_agg(json_build_object('weekday', h.weekday, 'start', to_char(h.start_time, 'HH24:MI'),
                       'end', to_char(h.end_time, 'HH24:MI')) ORDER BY h.weekday) FILTER (WHERE h.id IS NOT NULL), '[]') AS hours
       FROM masters m LEFT JOIN working_hours h ON h.master_id = m.id GROUP BY m.id ORDER BY m.id`
    )
    return rows
  }

  @Get('services')
  async services() {
    const { rows } = await this.pool.query(
      'SELECT id, name, duration_min AS "durationMin", price_cents AS "priceCents", active FROM services ORDER BY id'
    )
    return rows
  }

  @Patch('masters/:id')
  async patchMaster(@Param('id', ParseIntPipe) id: number, @Body() d: PatchMasterDto) {
    const r = await this.pool.query(
      'UPDATE masters SET name = COALESCE($2, name), active = COALESCE($3, active) WHERE id = $1',
      [id, d.name?.trim() ?? null, d.active ?? null]
    )
    if (!r.rowCount) throw new NotFoundException('Майстра не знайдено')
    return { ok: true }
  }

  @Patch('services/:id')
  async patchService(@Param('id', ParseIntPipe) id: number, @Body() d: PatchServiceDto) {
    const r = await this.pool.query(
      `UPDATE services SET name = COALESCE($2, name), duration_min = COALESCE($3, duration_min),
              price_cents = COALESCE($4, price_cents), active = COALESCE($5, active) WHERE id = $1`,
      [id, d.name?.trim() ?? null, d.durationMin ?? null, d.priceCents ?? null, d.active ?? null]
    )
    if (!r.rowCount) throw new NotFoundException('Послугу не знайдено')
    return { ok: true }
  }
}

import { BadRequestException, Body, Controller, Get, Inject, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsInt, IsString, Length, Matches, Max, Min, ValidateNested } from 'class-validator'
import { Pool } from 'pg'
import { AuthGuard } from '../auth/auth.guard'
import { PG } from '../db/db.module'

class CreateServiceDto {
  @IsString() @Length(2, 80) name: string
  @IsInt() @Min(5) @Max(480) durationMin: number
  @IsInt() @Min(0) priceCents: number
}
class CreateMasterDto {
  @IsString() @Length(2, 60) name: string
}
class HourDto {
  @IsInt() @Min(0) @Max(6) weekday: number
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) start: string
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) end: string
}
class SetHoursDto {
  @IsArray() @ArrayMaxSize(7) @ValidateNested({ each: true }) @Type(() => HourDto) hours: HourDto[]
}

@Controller()
export class CatalogController {
  constructor(@Inject(PG) private readonly pool: Pool) {}

  @Get('services')
  async services() {
    const { rows } = await this.pool.query(
      'SELECT id, name, duration_min AS "durationMin", price_cents AS "priceCents" FROM services WHERE active ORDER BY id'
    )
    return rows
  }

  @Get('masters')
  async masters() {
    const { rows } = await this.pool.query('SELECT id, name FROM masters WHERE active ORDER BY id')
    return rows
  }

  @Post('services')
  @UseGuards(AuthGuard)
  async createService(@Body() d: CreateServiceDto) {
    const { rows } = await this.pool.query(
      'INSERT INTO services (name, duration_min, price_cents) VALUES ($1,$2,$3) RETURNING id',
      [d.name.trim(), d.durationMin, d.priceCents]
    )
    return rows[0]
  }

  @Post('masters')
  @UseGuards(AuthGuard)
  async createMaster(@Body() d: CreateMasterDto) {
    const { rows } = await this.pool.query('INSERT INTO masters (name) VALUES ($1) RETURNING id', [d.name.trim()])
    return rows[0]
  }

  @Put('masters/:id/hours')
  @UseGuards(AuthGuard)
  async setHours(@Param('id', ParseIntPipe) id: number, @Body() d: SetHoursDto) {
    if (d.hours.some((h) => h.start >= h.end)) throw new BadRequestException('Початок має бути раніше за кінець')
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('DELETE FROM working_hours WHERE master_id = $1', [id])
      for (const h of d.hours)
        await client.query(
          'INSERT INTO working_hours (master_id, weekday, start_time, end_time) VALUES ($1,$2,$3,$4)',
          [id, h.weekday, h.start, h.end]
        )
      await client.query('COMMIT')
      return { ok: true }
    } catch (e) {
      await client.query('ROLLBACK')
      throw e
    } finally {
      client.release()
    }
  }
}

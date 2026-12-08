import { Controller, Get, Inject, Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { Pool } from 'pg'
import { AdminModule } from './admin/admin.module'
import { AuthModule } from './auth/auth.module'
import { BotModule } from './bot/bot.module'
import { BookingsModule } from './bookings/bookings.module'
import { CatalogModule } from './catalog/catalog.module'
import { DbModule, PG } from './db/db.module'

@Controller()
class HealthController {
  constructor(@Inject(PG) private readonly pool: Pool) {}

  @Get('health')
  async health() {
    await this.pool.query('SELECT 1')
    return { ok: true }
  }
}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }]), DbModule, AuthModule, CatalogModule, BookingsModule, BotModule, AdminModule],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

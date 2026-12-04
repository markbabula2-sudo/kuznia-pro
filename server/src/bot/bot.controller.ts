import { Body, Controller, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common'
import { SkipThrottle } from '@nestjs/throttler'
import { safeEqual } from '../common/safe-equal'
import { BotService } from './bot.service'
import { RemindersService } from './reminders.service'

@Controller()
@SkipThrottle()
export class BotController {
  constructor(private readonly bot: BotService, private readonly reminders: RemindersService) {}

  // Telegram додає секрет у заголовок: без нього запит відхиляється
  @Post('telegram/webhook')
  @HttpCode(200)
  async webhook(@Headers('x-telegram-bot-api-secret-token') secret: string, @Body() update: any) {
    const expected = process.env.TELEGRAM_WEBHOOK_SECRET
    if (!expected || !safeEqual(secret ?? '', expected)) throw new UnauthorizedException()
    await this.bot.handleUpdate(update)
    return { ok: true }
  }

  // Викликається зовнішнім планувальником (cron-job.org тощо) раз на 5-10 хвилин
  @Post('internal/reminders/run')
  @HttpCode(200)
  run(@Headers('x-cron-secret') secret: string) {
    const expected = process.env.CRON_SECRET
    if (!expected || !safeEqual(secret ?? '', expected)) throw new UnauthorizedException()
    return this.reminders.run()
  }
}

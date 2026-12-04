import { Module } from '@nestjs/common'
import { BookingsModule } from '../bookings/bookings.module'
import { BotController } from './bot.controller'
import { BotService } from './bot.service'
import { RemindersService } from './reminders.service'

@Module({
  imports: [BookingsModule],
  controllers: [BotController],
  providers: [BotService, RemindersService],
})
export class BotModule {}

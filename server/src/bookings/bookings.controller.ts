import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, IsString, Length, Matches, Min } from 'class-validator'
import { AuthGuard } from '../auth/auth.guard'
import { BookingsService } from './bookings.service'

const DATE = /^\d{4}-\d{2}-\d{2}$/

class AvailabilityDto {
  @Matches(DATE) date: string
  @Type(() => Number) @IsInt() @Min(1) serviceId: number
  @Type(() => Number) @IsInt() @Min(1) masterId: number
}
class CreateBookingDto {
  @IsInt() @Min(1) masterId: number
  @IsInt() @Min(1) serviceId: number
  @Matches(DATE) date: string
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) time: string
  @IsString() @Length(2, 60) clientName: string
  @Matches(/^\+?[0-9\s()-]{7,20}$/) clientPhone: string
  @IsOptional() @IsInt() telegramId?: number
}
class DateQueryDto {
  @Matches(DATE) date: string
}

@Controller()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get('availability')
  availability(@Query() q: AvailabilityDto) {
    return this.bookings.availability(q.date, q.serviceId, q.masterId)
  }

  @Post('bookings')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  create(@Body() dto: CreateBookingDto) {
    return this.bookings.create(dto)
  }

  @Get('bookings')
  @UseGuards(AuthGuard)
  list(@Query() q: DateQueryDto) {
    return this.bookings.listByDate(q.date)
  }

  @Patch('bookings/:id/cancel')
  @UseGuards(AuthGuard)
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.bookings.cancel(id)
  }
}

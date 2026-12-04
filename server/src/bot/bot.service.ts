import { ConflictException, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Bot, Context, GrammyError, InlineKeyboard, Keyboard } from 'grammy'
import { Pool } from 'pg'
import { BookingsService } from '../bookings/bookings.service'
import { PG } from '../db/db.module'
import { cb, parseSlot, RX } from './callbacks'

interface Pending {
  serviceId: number
  masterId: number
  date: string
  time: string
  expires: number
}

const DAYS = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']
const TTL = 15 * 60 * 1000

@Injectable()
export class BotService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Bot')
  private readonly tz = process.env.SHOP_TIMEZONE || 'Europe/Kyiv'
  private bot?: Bot
  private readonly pending = new Map<number, Pending>()

  constructor(@Inject(PG) private readonly pool: Pool, private readonly bookings: BookingsService) {}

  async onModuleInit() {
    const token = process.env.TELEGRAM_BOT_TOKEN
    if (!token) return this.log.warn('TELEGRAM_BOT_TOKEN не задано: бот вимкнено, API працює')
    const bot = (this.bot = new Bot(token))
    this.register(bot)
    bot.catch((e) => this.log.error(e.message))

    if (process.env.BOT_MODE === 'webhook') {
      const { PUBLIC_URL, TELEGRAM_WEBHOOK_SECRET } = process.env
      if (!PUBLIC_URL || !TELEGRAM_WEBHOOK_SECRET) throw new Error('Для BOT_MODE=webhook задай PUBLIC_URL і TELEGRAM_WEBHOOK_SECRET')
      await bot.init()
      await bot.api.setWebhook(`${PUBLIC_URL}/api/telegram/webhook`, {
        secret_token: TELEGRAM_WEBHOOK_SECRET,
        allowed_updates: ['message', 'callback_query'],
      })
      this.log.log(`Вебхук встановлено, бот @${bot.botInfo.username}`)
    } else {
      await bot.api.deleteWebhook()
      void bot.start({ onStart: (u) => this.log.log(`Бот @${u.username} запущено (polling)`) }).catch((e) => this.log.error(e.message))
    }
  }

  async onModuleDestroy() {
    try {
      await this.bot?.stop()
    } catch {
      /* бот міг не бути запущений у polling */
    }
  }

  handleUpdate(update: any) {
    return this.bot?.handleUpdate(update)
  }

  async send(telegramId: number | string, text: string) {
    try {
      await this.bot?.api.sendMessage(telegramId, text)
      return true
    } catch (e: any) {
      this.log.warn(`Не вдалося надіслати ${telegramId}: ${e.message}`)
      return false
    }
  }

  private notifyOwner(text: string) {
    const id = process.env.OWNER_TELEGRAM_ID
    if (id) void this.send(id, text)
  }

  // ---------- допоміжні ----------
  private async show(ctx: Context, text: string, kb?: InlineKeyboard) {
    try {
      if (ctx.callbackQuery) await ctx.editMessageText(text, { reply_markup: kb })
      else await ctx.reply(text, { reply_markup: kb })
    } catch (e) {
      // подвійний тап на кнопці: Telegram відхиляє редагування ідентичного повідомлення, це не помилка
      if (e instanceof GrammyError && e.description.includes('message is not modified')) return
      throw e
    }
  }

  private getPending(id: number) {
    const p = this.pending.get(id)
    if (!p || p.expires < Date.now()) {
      this.pending.delete(id)
      return undefined
    }
    return p
  }

  private async describe(serviceId: number, masterId: number) {
    const { rows } = await this.pool.query(
      'SELECT s.name AS service, s.price_cents AS price, m.name AS master FROM services s, masters m WHERE s.id = $1 AND m.id = $2',
      [serviceId, masterId]
    )
    return rows[0] as { service: string; price: number; master: string } | undefined
  }

  private async getClient(telegramId: number) {
    const { rows } = await this.pool.query('SELECT name, phone FROM tg_clients WHERE telegram_id = $1', [telegramId])
    return rows[0] as { name: string; phone: string } | undefined
  }

  // ---------- екрани ----------
  private async showServices(ctx: Context) {
    const { rows } = await this.pool.query('SELECT id, name, price_cents FROM services WHERE active ORDER BY id')
    const kb = new InlineKeyboard()
    for (const s of rows) kb.text(`${s.name}, ${s.price_cents / 100} грн`, cb.service(s.id)).row()
    await this.show(ctx, 'Оберіть послугу:', kb)
  }

  private async showMasters(ctx: Context, serviceId: number) {
    const { rows } = await this.pool.query('SELECT id, name FROM masters WHERE active ORDER BY id')
    const kb = new InlineKeyboard()
    for (const m of rows) kb.text(m.name, cb.master(serviceId, m.id)).row()
    kb.text('« Назад', cb.home)
    await this.show(ctx, 'Оберіть майстра:', kb)
  }

  private async showDates(ctx: Context, serviceId: number, masterId: number) {
    const { rows } = await this.pool.query(
      `SELECT to_char(d, 'YYYY-MM-DD') AS d FROM generate_series(
         (now() AT TIME ZONE $1)::date, (now() AT TIME ZONE $1)::date + 6, interval '1 day') AS d`,
      [this.tz]
    )
    const kb = new InlineKeyboard()
    rows.forEach((r, i) => {
      const label = `${DAYS[new Date(`${r.d}T12:00:00Z`).getUTCDay()]} ${r.d.slice(8)}.${r.d.slice(5, 7)}`
      kb.text(label, cb.date(serviceId, masterId, r.d))
      if (i % 3 === 2) kb.row()
    })
    kb.row().text('« Назад', cb.service(serviceId))
    await this.show(ctx, 'Оберіть дату:', kb)
  }

  private async showSlots(ctx: Context, serviceId: number, masterId: number, date: string) {
    const { slots } = await this.bookings.availability(date, serviceId, masterId)
    const kb = new InlineKeyboard()
    slots.forEach((t, i) => {
      kb.text(t, cb.slot(serviceId, masterId, date, t))
      if (i % 4 === 3) kb.row()
    })
    kb.row().text('« Інша дата', cb.master(serviceId, masterId))
    await this.show(ctx, slots.length ? `Вільний час на ${date}:` : `На ${date} вільних годин немає.`, kb)
  }

  private async showConfirm(ctx: Context, p: Pending) {
    const d = await this.describe(p.serviceId, p.masterId)
    if (!d) return this.show(ctx, 'Послугу чи майстра не знайдено. Натисніть /start.')
    const kb = new InlineKeyboard().text('✅ Підтвердити', cb.ok).text('Скасувати', cb.home)
    await this.show(
      ctx,
      `Перевірте запис:\n${d.service}, ${d.price / 100} грн\nМайстер: ${d.master}\n${p.date} о ${p.time}`,
      kb
    )
  }

  private async showMy(ctx: Context) {
    const rows = await this.bookings.listUpcomingByTelegram(ctx.from!.id)
    if (!rows.length) return ctx.reply('Активних записів немає. Натисніть /start, щоб записатися.')
    const kb = new InlineKeyboard()
    for (const r of rows) kb.text(`Скасувати ${r.at}, ${r.service}`, cb.cancel(r.id)).row()
    await ctx.reply(`Ваші записи:\n${rows.map((r) => `${r.at}, ${r.service}, ${r.master}`).join('\n')}`, { reply_markup: kb })
  }

  // ---------- реєстрація обробників ----------
  private register(bot: Bot) {
    bot.command('start', (ctx) => this.showServices(ctx))
    bot.command('help', (ctx) => ctx.reply('/start, записатися\n/my, мої записи'))
    bot.command('my', (ctx) => this.showMy(ctx))

    bot.callbackQuery(cb.home, async (ctx) => {
      await ctx.answerCallbackQuery()
      await this.showServices(ctx)
    })
    bot.callbackQuery(RX.service, async (ctx) => {
      await ctx.answerCallbackQuery()
      await this.showMasters(ctx, +(ctx.match as RegExpMatchArray)[1])
    })
    bot.callbackQuery(RX.master, async (ctx) => {
      await ctx.answerCallbackQuery()
      const m = ctx.match as RegExpMatchArray
      await this.showDates(ctx, +m[1], +m[2])
    })
    bot.callbackQuery(RX.date, async (ctx) => {
      await ctx.answerCallbackQuery()
      const m = ctx.match as RegExpMatchArray
      await this.showSlots(ctx, +m[1], +m[2], m[3])
    })

    bot.callbackQuery(RX.slot, async (ctx) => {
      await ctx.answerCallbackQuery()
      const p: Pending = { ...parseSlot(ctx.match as RegExpMatchArray), expires: Date.now() + TTL }
      this.pending.set(ctx.from.id, p)
      if (await this.getClient(ctx.from.id)) return this.showConfirm(ctx, p)
      const kb = new Keyboard().requestContact('📱 Поділитися номером').oneTime().resized()
      await ctx.reply('Щоб завершити запис, поділіться номером телефону кнопкою нижче.', { reply_markup: kb })
    })

    bot.on('message:contact', async (ctx) => {
      const c = ctx.message.contact
      if (c.user_id !== ctx.from.id) return ctx.reply('Надішліть, будь ласка, власний контакт кнопкою.')
      const phone = c.phone_number.startsWith('+') ? c.phone_number : `+${c.phone_number}`
      const name =
        [c.first_name, ctx.from.first_name].map((n) => (n ?? '').trim()).find((n) => n.length >= 2)?.slice(0, 60) ?? 'Клієнт'
      await this.pool.query(
        `INSERT INTO tg_clients (telegram_id, name, phone) VALUES ($1,$2,$3)
         ON CONFLICT (telegram_id) DO UPDATE SET name = EXCLUDED.name, phone = EXCLUDED.phone`,
        [ctx.from.id, name, phone]
      )
      await ctx.reply('Дякуємо!', { reply_markup: { remove_keyboard: true } })
      const p = this.getPending(ctx.from.id)
      if (!p) return ctx.reply('Натисніть /start, щоб обрати час.')
      await this.showConfirm(ctx, p)
    })

    bot.callbackQuery(cb.ok, async (ctx) => {
      await ctx.answerCallbackQuery()
      const p = this.getPending(ctx.from.id)
      const client = await this.getClient(ctx.from.id)
      if (!p || !client) return this.show(ctx, 'Сесія застаріла. Натисніть /start.')
      try {
        await this.bookings.create({ ...p, clientName: client.name, clientPhone: client.phone, telegramId: ctx.from.id })
        this.pending.delete(ctx.from.id)
        const d = await this.describe(p.serviceId, p.masterId)
        await this.show(ctx, `Записано! ${p.date} о ${p.time}, ${d?.service}, майстер ${d?.master}.\nМи нагадаємо про візит. Мої записи: /my`)
        this.notifyOwner(`Новий запис: ${p.date} ${p.time}, ${d?.service}, ${d?.master}, ${client.name} ${client.phone}`)
      } catch (e) {
        if (e instanceof ConflictException) {
          const kb = new InlineKeyboard().text('Обрати інший час', cb.date(p.serviceId, p.masterId, p.date))
          return this.show(ctx, 'Цей час щойно зайняли.', kb)
        }
        this.log.error((e as Error).message)
        await this.show(ctx, 'Сталася помилка, спробуйте пізніше.')
      }
    })

    bot.callbackQuery(RX.cancel, async (ctx) => {
      await ctx.answerCallbackQuery()
      const id = +(ctx.match as RegExpMatchArray)[1]
      const ok = await this.bookings.cancelOwn(id, ctx.from.id)
      await this.show(ctx, ok ? 'Запис скасовано.' : 'Не вдалося скасувати: запис не знайдено або вже минув.')
      if (ok) this.notifyOwner(`Клієнт скасував запис №${id}`)
    })

    bot.on('message', (ctx) => ctx.reply('Натисніть /start, щоб записатися.'))
  }
}
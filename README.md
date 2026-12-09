# Кузня Pro

[![CI](https://github.com/markbabula2-sudo/kuznia-pro/actions/workflows/ci.yml/badge.svg)](https://github.com/markbabula2-sudo/kuznia-pro/actions/workflows/ci.yml)

Система запису для барбершопу: клієнти записуються в Telegram-боті, власник керує розкладом, майстрами, послугами й дивиться статистику у вебпанелі.

**Демо панелі:** [_додай посилання після деплою_](https://kuznia-pro.vercel.app) · **Бот:** @kuznia_demo_bot

![Огляд](docs/dashboard.png)

| Telegram-бот | Записи | Каталог |
|---|---|---|
| ![Бот](docs/bot.png) | ![Записи](docs/bookings.png) | ![Каталог](docs/catalog.png) |

## Можливості
- **Бот:** послуга, майстер, дата, вільний час, підтвердження; `/my` показує записи й дозволяє скасувати лише власні; нагадування за добу й за годину
- **Панель власника:** вхід, огляд (виручка, візити, скасування, графік записів, виручка по майстрах, топ послуг), записи за день, каталог (послуги, майстри, графіки роботи), клієнти з пошуком
- **Сповіщення власнику** в Telegram про нові записи й скасування

## Архітектура
```mermaid
flowchart LR
  C["Клієнт у Telegram"] -->|webhook| API
  O["Власник"] --> W["Панель React, Vercel"]
  W -->|"/api через проксі"| API["NestJS API, Render"]
  API --> DB[("PostgreSQL, Neon")]
  API -->|сповіщення| T["Telegram Bot API"]
  CR["Планувальник"] -->|"POST /api/internal/reminders/run"| API
```

## Схема бази даних
```mermaid
erDiagram
  MASTERS ||--o{ WORKING_HOURS : "має графік"
  MASTERS ||--o{ BOOKINGS : обслуговує
  SERVICES ||--o{ BOOKINGS : "обрана в"
  MASTERS { int id PK
    text name
    bool active }
  SERVICES { int id PK
    text name
    int duration_min
    int price_cents
    bool active }
  WORKING_HOURS { int master_id FK
    smallint weekday
    time start_time
    time end_time }
  BOOKINGS { int id PK
    int master_id FK
    int service_id FK
    timestamptz starts_at
    timestamptz ends_at
    int price_cents
    text status
    bigint telegram_id }
  TG_CLIENTS { bigint telegram_id PK
    text name
    text phone }
  USERS { int id PK
    text email
    text role }
```

## Ключові рішення
- **Подвійне бронювання неможливе:** слоти рахує чиста функція `computeSlots` (покрита тестами), а остаточний захист від гонки дає `EXCLUDE USING gist` у PostgreSQL. Два одночасні запити на той самий час: другий отримає `409`.
- **Ціна фіксується в записі** (`bookings.price_cents`), тому зміна прайсу не псує історичну виручку.
- **Нагадування без дублів:** прапорець ставиться в тому ж SQL-запиті, що вибирає записи (`FOR UPDATE SKIP LOCKED`), два одночасні виклики не надішлють повідомлення двічі.
- **Безпека:** публічної реєстрації немає (власник створюється сідом); bcrypt; JWT лише в httpOnly-куці; rate limit; валідація всіх входів (class-validator, whitelist); параметризовані SQL-запити; helmet; секретний заголовок вебхука Telegram і секрет для планувальника (порівняння за сталий час); номер телефону береться лише з власного контакту користувача.
- **Часові зони:** час зберігається як `timestamptz`, розклад рахується в `SHOP_TIMEZONE`.

## Стек
TypeScript, NestJS, PostgreSQL (Neon), grammY, React, Vite, Tailwind CSS, Jest, Docker, GitHub Actions, Render, Vercel

## Локальний запуск
```bash
# сервер
cd server
cp .env.example .env     # заповни значення
npm install
npm run migrate
npm run seed             # власник і демо-дані
npm run start:dev
npm test

# панель (другий термінал)
cd client
npm install
npm run dev              # http://localhost:5173
```

### Через Docker
```bash
cp .env.example .env     # заповни значення
docker compose up --build
docker compose exec api node dist/db/seed.js
# панель: http://localhost:8080
```

## Деплой
- **API і бот:** Render (Root Directory `server`; Build: `npm install --include=dev && npm run build`; Start: `npm run migrate:prod && npm start`; `BOT_MODE=webhook`)
- **Панель:** Vercel (Root Directory `client`); у `client/vercel.json` запити `/api` проксуються на API, тому cookie входу працює без CORS-складнощів
- **База:** Neon
- **Нагадування:** зовнішній планувальник викликає `POST /api/internal/reminders/run` із заголовком `x-cron-secret` кожні 5-10 хвилин

## API
| Метод | Шлях | Доступ | Опис |
|---|---|---|---|
| GET | `/api/health` | публічно | Стан сервера й бази |
| GET | `/api/services`, `/api/masters` | публічно | Каталог |
| GET | `/api/availability?date=&serviceId=&masterId=` | публічно | Вільні слоти |
| POST | `/api/bookings` | публічно | Створити запис |
| POST | `/api/auth/login`, `/api/auth/logout` | публічно | Вхід і вихід |
| GET | `/api/auth/me` | власник | Поточний користувач |
| GET | `/api/bookings?date=` | власник | Записи за день |
| PATCH | `/api/bookings/:id/cancel` | власник | Скасувати запис |
| GET | `/api/admin/stats?days=7\|30\|90` | власник | Статистика |
| GET | `/api/admin/clients`, `/masters`, `/services` | власник | Списки для панелі |
| PATCH | `/api/admin/masters/:id`, `/services/:id` | власник | Редагування |
| POST | `/api/services`, `/api/masters` | власник | Додати |
| PUT | `/api/masters/:id/hours` | власник | Графік роботи |
| POST | `/api/telegram/webhook` | Telegram | Вебхук (секретний заголовок) |
| POST | `/api/internal/reminders/run` | планувальник | Нагадування (секретний заголовок) |

## Обмеження
- Одна точка (один барбершоп), без онлайн-оплати
- Незавершений вибір у боті зберігається в памʼяті процесу й губиться при перезапуску (клієнт просто обирає знову)
- Нагадування надсилаються не більше одного разу: прапорець ставиться до відправки
- На безкоштовних планах Render і Neon сервіси можуть «засинати», і перший запит після простою повільніший

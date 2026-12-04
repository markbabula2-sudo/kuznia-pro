ALTER TABLE bookings
  ADD COLUMN reminded_24h BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN reminded_1h  BOOLEAN NOT NULL DEFAULT false;

-- запамʼятовуємо контакт клієнта з Telegram, щоб не питати номер щоразу
CREATE TABLE tg_clients (
  telegram_id BIGINT PRIMARY KEY,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_bookings_remind ON bookings (starts_at) WHERE status = 'booked';

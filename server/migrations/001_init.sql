CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE masters (
  id     SERIAL PRIMARY KEY,
  name   TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE services (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  duration_min INT NOT NULL CHECK (duration_min > 0),
  price_cents  INT NOT NULL CHECK (price_cents >= 0),
  active       BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE working_hours (
  id         SERIAL PRIMARY KEY,
  master_id  INT NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
  weekday    SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time   TIME NOT NULL CHECK (end_time > start_time),
  UNIQUE (master_id, weekday)
);

CREATE TABLE bookings (
  id           SERIAL PRIMARY KEY,
  master_id    INT NOT NULL REFERENCES masters(id),
  service_id   INT NOT NULL REFERENCES services(id),
  client_name  TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  telegram_id  BIGINT,
  starts_at    TIMESTAMPTZ NOT NULL,
  ends_at      TIMESTAMPTZ NOT NULL CHECK (ends_at > starts_at),
  status       TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'cancelled', 'done')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- два активні записи одного майстра не можуть перетинатися в часі
  EXCLUDE USING gist (master_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status = 'booked')
);

CREATE INDEX idx_bookings_starts_at ON bookings (starts_at);
CREATE INDEX idx_bookings_telegram ON bookings (telegram_id);

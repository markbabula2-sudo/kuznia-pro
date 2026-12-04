import 'dotenv/config'
import { hash } from 'bcryptjs'
import { makePool } from './pool'

async function run() {
  const { OWNER_EMAIL, OWNER_PASSWORD } = process.env
  if (!OWNER_EMAIL || !OWNER_PASSWORD || OWNER_PASSWORD.length < 8) {
    throw new Error('Задай OWNER_EMAIL та OWNER_PASSWORD (мінімум 8 символів) у .env')
  }
  const pool = makePool()
  await pool.query(
    "INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'owner') ON CONFLICT (email) DO NOTHING",
    [OWNER_EMAIL.toLowerCase(), await hash(OWNER_PASSWORD, 12)]
  )
  const { rowCount } = await pool.query('SELECT 1 FROM masters LIMIT 1')
  if (!rowCount) {
    for (const [n, d, p] of [
      ['Класична стрижка', 45, 50000],
      ['Стрижка + борода', 75, 80000],
      ['Догляд за бородою', 30, 40000],
      ['Королівське гоління', 40, 60000],
    ])
      await pool.query('INSERT INTO services (name, duration_min, price_cents) VALUES ($1,$2,$3)', [n, d, p])
    for (const name of ['Андрій', 'Максим', 'Олег']) {
      const { rows } = await pool.query('INSERT INTO masters (name) VALUES ($1) RETURNING id', [name])
      for (let wd = 0; wd <= 6; wd++)
        await pool.query(
          "INSERT INTO working_hours (master_id, weekday, start_time, end_time) VALUES ($1,$2,'10:00','20:00')",
          [rows[0].id, wd]
        )
    }
  }
  console.log('seed done')
  await pool.end()
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})

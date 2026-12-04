import 'dotenv/config'
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { makePool } from './pool'

async function run() {
  const pool = makePool()
  await pool.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())'
  )
  const dir = join(process.cwd(), 'migrations')
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    const done = await pool.query('SELECT 1 FROM schema_migrations WHERE name = $1', [file])
    if (done.rowCount) continue
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(readFileSync(join(dir, file), 'utf8'))
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
      await client.query('COMMIT')
      console.log('applied', file)
    } catch (e) {
      await client.query('ROLLBACK')
      throw e
    } finally {
      client.release()
    }
  }
  await pool.end()
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})

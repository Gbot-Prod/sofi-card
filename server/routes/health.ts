import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { db } from '../db/client.ts'

export const healthRoutes = new Hono().get('/health', async (c) => {
  await db.execute(sql`select 1`)
  c.header('Cache-Control', 'no-store')
  return c.json({ ok: true })
})

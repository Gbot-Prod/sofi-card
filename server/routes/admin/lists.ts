// CRUD + reorder for the sortable content lists (packages, add-ons, FAQ, testimonials).
import { eq, inArray, max, sql } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { orderSchema } from '../../../shared/admin.ts'
import { db } from '../../db/client.ts'
import type { AdminEnv } from '../../lib/session.ts'
import { isUniqueViolation } from '../../lib/pgError.ts'
import { parseJson } from '../../lib/validate.ts'

type SortableTable = PgTable & { id: PgColumn; sort: PgColumn }

type Options = {
  table: SortableTable
  /** Text slugs (packages, add-ons) or serial numbers (FAQ, testimonials). */
  idKind: 'slug' | 'serial'
  create: z.ZodType<Record<string, unknown>>
  patch: z.ZodType<Record<string, unknown>>
  /** Why the row can't be deleted (e.g. a booking references it), or null. */
  blockDelete?: (id: string | number) => Promise<string | null>
}

export function listRoutes(o: Options) {
  const parseId = (raw: string) => {
    if (o.idKind === 'slug') return raw
    const n = Number(raw)
    if (!Number.isInteger(n)) throw new HTTPException(400, { message: 'Bad id' })
    return n
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const table = o.table as any

  return new Hono<AdminEnv>()
    .post('/', async (c) => {
      const data = await parseJson(c, o.create)
      const [{ last }] = await db.select({ last: max(o.table.sort) }).from(table)
      try {
        const [row] = await db
          .insert(table)
          .values({ ...data, sort: ((last as number | null) ?? -1) + 1 })
          .returning()
        return c.json(row, 201)
      } catch (e) {
        if (isUniqueViolation(e)) throw new HTTPException(409, { message: 'That id is already used' })
        throw e
      }
    })
    .patch('/:id', async (c) => {
      const data = await parseJson(c, o.patch)
      if (!Object.keys(data).length) throw new HTTPException(400, { message: 'Nothing to change' })
      const [row] = await db.update(table).set(data).where(eq(o.table.id, parseId(c.req.param('id')))).returning()
      if (!row) throw new HTTPException(404, { message: 'Not found' })
      return c.json(row)
    })
    .delete('/:id', async (c) => {
      const id = parseId(c.req.param('id'))
      const blocked = await o.blockDelete?.(id)
      if (blocked) return c.json({ error: blocked }, 409)
      const [row] = await db.delete(table).where(eq(o.table.id, id)).returning()
      if (!row) throw new HTTPException(404, { message: 'Not found' })
      return c.json({ ok: true })
    })
    .put('/order', async (c) => {
      const { ids } = await parseJson(c, orderSchema)
      const typed = ids.map((id) => parseId(String(id)))
      await db.transaction(async (tx) => {
        const existing = await tx.select({ id: o.table.id }).from(table).where(inArray(o.table.id, typed))
        if (existing.length !== typed.length) throw new HTTPException(400, { message: 'Unknown id in order' })
        await tx
          .update(table)
          .set({ sort: sql`array_position(${sql.param(typed)}::${sql.raw(o.idKind === 'slug' ? 'text' : 'int')}[], ${o.table.id}) - 1` })
          .where(inArray(o.table.id, typed))
      })
      return c.json({ ok: true })
    })
}

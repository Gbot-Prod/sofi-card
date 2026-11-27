import { eq, sql } from 'drizzle-orm'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'

/** Whether any booking's price snapshot references a package or add-on (so it must be hidden, not deleted). */
export async function bookingRefsTo(kind: 'package' | 'addOn', id: string): Promise<boolean> {
  const where =
    kind === 'package'
      ? eq(t.bookings.packageId, id)
      : sql`${t.bookings.addOns} @> ${JSON.stringify([{ id }])}::jsonb`
  const [row] = await db.select({ id: t.bookings.id }).from(t.bookings).where(where).limit(1)
  return Boolean(row)
}

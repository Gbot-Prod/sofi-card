import { randomInt } from 'node:crypto'
import { and, between, eq, gte, inArray, lte } from 'drizzle-orm'
import { HTTPException } from 'hono/http-exception'
import { addDays, minBookingDate } from '../../shared/booking.ts'
import { HOLDS_DATE } from '../../shared/policy.ts'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { env } from '../env.ts'
import type { BookingForEmail } from './email/templates/booking.ts'
import { sendEmail, type Email } from './email/index.ts'
import { isUniqueViolation } from './pgError.ts'

export type Booking = typeof t.bookings.$inferSelect
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db

// No 0/O/1/I/L so refs read clearly over the phone.
const REF_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const makeRef = () => `SPH-${Array.from({ length: 4 }, () => REF_CHARS[randomInt(REF_CHARS.length)]).join('')}`

export const manageLink = (ref: string, token: string) => `${env.PUBLIC_URL}/booking/${ref}?t=${encodeURIComponent(token)}`
export const adminLink = (id: string) => `${env.PUBLIC_URL}/admin/bookings/${id}`

/** Dates nobody can request: blocked, held by an accepted/confirmed booking, or before tomorrow (Manila). */
export async function unavailableDates(from: string, to: string, now = new Date()) {
  const [blocked, held] = await Promise.all([
    db.select({ date: t.blockedDates.date }).from(t.blockedDates).where(between(t.blockedDates.date, from, to)),
    db
      .select({ date: t.bookings.date })
      .from(t.bookings)
      .where(and(inArray(t.bookings.status, [...HOLDS_DATE]), gte(t.bookings.date, from), lte(t.bookings.date, to))),
  ])
  const out = new Set([...blocked, ...held].map((r) => r.date))
  const min = minBookingDate(now)
  for (let d = from; d < min && d <= to; d = addDays(d, 1)) out.add(d)
  return [...out].sort()
}

export async function isDateUnavailable(date: string, now = new Date()) {
  return (await unavailableDates(date, date, now)).length > 0
}

export async function logEvent(tx: Tx, bookingId: string, type: string, actor: 'client' | 'admin' | 'system', data: Record<string, unknown> = {}) {
  await tx.insert(t.bookingEvents).values({ bookingId, type, actor, data })
}

/** Postgres unique violation on the one-shoot-per-day index. */
export const isDateTaken = (e: unknown) => isUniqueViolation(e, 'one_shoot_per_day')

export const dateTaken = () => new HTTPException(409, { message: 'That date is already taken.' })

export const forEmail = (b: Booking): BookingForEmail => ({
  ref: b.ref,
  name: b.name,
  email: b.email,
  phone: b.phone,
  date: b.date,
  shootType: b.shootType,
  location: b.location,
  notes: b.notes,
  portfolioOptOut: b.portfolioOptOut,
  packageName: b.packageName,
  addOns: b.addOns.map((a) => ({ name: a.name, qty: a.qty, unit: a.unit })),
  estTotalMin: b.estTotalMin,
  estTotalMax: b.estTotalMax,
  agreedTotal: b.agreedTotal,
  depositAmount: b.depositAmount,
})

/**
 * Sends an email about a booking. A failure never fails the request: it's
 * logged as a booking event so the admin can see it and resend.
 */
export async function notify(bookingId: string, kind: string, email: Email) {
  try {
    await sendEmail(email)
  } catch (e) {
    console.error(JSON.stringify({ level: 'error', msg: 'email failed', kind, bookingId, err: String(e) }))
    await logEvent(db, bookingId, 'email_failed', 'system', { kind, to: email.to, error: String(e).slice(0, 300) }).catch(() => {})
  }
}

export async function loadBooking(id: string) {
  const [b] = await db.select().from(t.bookings).where(eq(t.bookings.id, id))
  if (!b) throw new HTTPException(404, { message: 'Booking not found' })
  return b
}

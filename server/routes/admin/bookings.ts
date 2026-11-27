import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { isoDate } from '../../../shared/booking.ts'
import type { AdminBookingDetail, AdminBookingRow, CalendarDay, ContractData } from '../../../shared/bookings.ts'
import { BOOKING_STATUSES, HOLDS_DATE, isDepositOverdue, type BookingStatus } from '../../../shared/policy.ts'
import { db } from '../../db/client.ts'
import * as t from '../../db/schema.ts'
import { dateTaken, forEmail, isDateTaken, loadBooking, logEvent, manageLink, notify, type Booking } from '../../lib/bookings.ts'
import { bookingEmails } from '../../lib/email/templates/booking.ts'
import type { AdminEnv } from '../../lib/session.ts'
import { hashToken, randomToken } from '../../lib/tokens.ts'
import { parseJson, parseWith } from '../../lib/validate.ts'
import { loadSettings } from './content.ts'

const iso = (d: Date | null) => (d ? d.toISOString() : null)
const balanceOf = (b: Booking) => (b.depositReceivedAt && b.agreedTotal != null ? b.agreedTotal - (b.depositAmount ?? 0) : null)

function toRow(b: Booking, depositDueHours: number, pendingReschedules: number): AdminBookingRow {
  return {
    id: b.id,
    ref: b.ref,
    status: b.status,
    date: b.date,
    name: b.name,
    shootType: b.shootType,
    packageName: b.packageName,
    estTotalMin: b.estTotalMin,
    estTotalMax: b.estTotalMax,
    agreedTotal: b.agreedTotal,
    depositOverdue: isDepositOverdue(b.status, b.acceptedAt, depositDueHours),
    refundDue: b.refundDue,
    refunded: b.refundedAt !== null,
    pendingReschedules,
    createdAt: b.createdAt.toISOString(),
  }
}

/**
 * Manage links only exist as hashes, so emails that need one (accepted,
 * confirmed, reschedule approved) rotate the token. The newest email always
 * has the working link.
 */
async function freshManageLink(b: Booking) {
  const token = randomToken()
  await db.update(t.bookings).set({ manageTokenHash: hashToken(token) }).where(eq(t.bookings.id, b.id))
  return manageLink(b.ref, token)
}

/** Moves a booking from one of `from` to a new status in a transaction, logging an event. 409 if it changed meanwhile. */
async function transition(id: string, from: BookingStatus[], set: Partial<typeof t.bookings.$inferInsert>, event: string, data: Record<string, unknown> = {}) {
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.bookings)
        .set(set)
        .where(and(eq(t.bookings.id, id), inArray(t.bookings.status, from)))
        .returning()
      if (!row) {
        const [cur] = await tx.select({ status: t.bookings.status }).from(t.bookings).where(eq(t.bookings.id, id))
        if (!cur) throw new HTTPException(404, { message: 'Booking not found' })
        throw new HTTPException(409, { message: `Can't do that while the booking is ${cur.status.replace('_', ' ')}.` })
      }
      await logEvent(tx, id, event, 'admin', data)
      return row
    })
  } catch (e) {
    if (isDateTaken(e)) throw dateTaken()
    throw e
  }
}

const messageBody = z.object({ message: z.string().trim().max(2000).optional() })

export const adminBookingRoutes = new Hono<AdminEnv>()
  .get('/bookings', async (c) => {
    c.header('Cache-Control', 'no-store')
    const q = parseWith(
      z.object({ status: z.string().optional(), from: isoDate.optional(), to: isoDate.optional() }),
      c.req.query(),
    )
    const statuses = q.status?.split(',').filter((s): s is BookingStatus => (BOOKING_STATUSES as readonly string[]).includes(s))
    const where = and(
      statuses?.length ? inArray(t.bookings.status, statuses) : undefined,
      q.from ? gte(t.bookings.date, q.from) : undefined,
      q.to ? lte(t.bookings.date, q.to) : undefined,
    )
    const [rows, settings, pending] = await Promise.all([
      db.select().from(t.bookings).where(where).orderBy(asc(t.bookings.date), asc(t.bookings.createdAt)),
      loadSettings(),
      db
        .select({ bookingId: t.rescheduleRequests.bookingId, n: sql<number>`count(*)::int` })
        .from(t.rescheduleRequests)
        .where(eq(t.rescheduleRequests.status, 'pending'))
        .groupBy(t.rescheduleRequests.bookingId),
    ])
    const pendingBy = new Map(pending.map((p) => [p.bookingId, p.n]))
    return c.json(rows.map((b) => toRow(b, settings.depositDueHours, pendingBy.get(b.id) ?? 0)))
  })

  .get('/bookings/calendar', async (c) => {
    c.header('Cache-Control', 'no-store')
    const q = parseWith(z.object({ from: isoDate, to: isoDate }), c.req.query())
    const [held, blocked, pending] = await Promise.all([
      db.select().from(t.bookings).where(and(inArray(t.bookings.status, [...HOLDS_DATE]), gte(t.bookings.date, q.from), lte(t.bookings.date, q.to))),
      db.select().from(t.blockedDates).where(and(gte(t.blockedDates.date, q.from), lte(t.blockedDates.date, q.to))),
      db
        .select({ date: t.bookings.date, n: sql<number>`count(*)::int` })
        .from(t.bookings)
        .where(and(eq(t.bookings.status, 'pending'), gte(t.bookings.date, q.from), lte(t.bookings.date, q.to)))
        .groupBy(t.bookings.date),
    ])
    const days = new Map<string, CalendarDay>()
    const day = (date: string) => days.get(date) ?? days.set(date, { date, pending: 0 }).get(date)!
    for (const b of held) day(b.date).held = { id: b.id, ref: b.ref, status: b.status, name: b.name }
    for (const d of blocked) day(d.date).blocked = d.reason ?? ''
    for (const p of pending) day(p.date).pending = p.n
    return c.json([...days.values()].sort((a, b) => a.date.localeCompare(b.date)))
  })

  .get('/bookings/:id', async (c) => {
    c.header('Cache-Control', 'no-store')
    const b = await loadBooking(c.req.param('id'))
    const [settings, events, reschedules, sameDate, pendingCount] = await Promise.all([
      loadSettings(),
      db.select().from(t.bookingEvents).where(eq(t.bookingEvents.bookingId, b.id)).orderBy(desc(t.bookingEvents.createdAt), desc(t.bookingEvents.id)),
      db.select().from(t.rescheduleRequests).where(eq(t.rescheduleRequests.bookingId, b.id)).orderBy(desc(t.rescheduleRequests.createdAt)),
      db
        .select({ id: t.bookings.id, ref: t.bookings.ref, name: t.bookings.name })
        .from(t.bookings)
        .where(and(eq(t.bookings.date, b.date), eq(t.bookings.status, 'pending'), ne(t.bookings.id, b.id))),
      db.select({ n: sql<number>`count(*)::int` }).from(t.rescheduleRequests).where(and(eq(t.rescheduleRequests.bookingId, b.id), eq(t.rescheduleRequests.status, 'pending'))),
    ])
    const detail: AdminBookingDetail = {
      ...toRow(b, settings.depositDueHours, pendingCount[0]?.n ?? 0),
      email: b.email,
      phone: b.phone,
      location: b.location,
      notes: b.notes,
      portfolioOptOut: b.portfolioOptOut,
      termsVersion: b.termsVersionId,
      packageId: b.packageId,
      packagePrice: b.packagePrice,
      packageHours: b.packageHours,
      packagePhotos: b.packagePhotos,
      addOns: b.addOns,
      depositAmount: b.depositAmount,
      acceptedAt: iso(b.acceptedAt),
      depositReceivedAt: iso(b.depositReceivedAt),
      depositMethod: b.depositMethod,
      balancePaidAt: iso(b.balancePaidAt),
      balance: balanceOf(b),
      rescheduleCount: b.rescheduleCount,
      cancelledBy: b.cancelledBy,
      cancelReason: b.cancelReason,
      cancelledAt: iso(b.cancelledAt),
      refundedAt: iso(b.refundedAt),
      adminNote: b.adminNote,
      events: events.map((e) => ({ id: e.id, type: e.type, actor: e.actor, data: e.data, createdAt: e.createdAt.toISOString() })),
      reschedules: reschedules.map((r) => ({ id: r.id, fromDate: r.fromDate, toDate: r.toDate, status: r.status, requiresNewDeposit: r.requiresNewDeposit, createdAt: r.createdAt.toISOString(), decidedAt: iso(r.decidedAt) })),
      sameDatePending: sameDate,
    }
    return c.json(detail)
  })

  .post('/bookings/:id/accept', async (c) => {
    const { agreedTotal } = await parseJson(c, z.object({ agreedTotal: z.number().int().positive() }))
    const settings = await loadSettings()
    const b = await transition(
      c.req.param('id'),
      ['pending'],
      { status: 'accepted', agreedTotal, depositAmount: settings.depositAmount, acceptedAt: new Date() },
      'accepted',
      { agreedTotal, depositAmount: settings.depositAmount },
    )
    await notify(b.id, 'accepted', { to: b.email, ...bookingEmails.accepted(forEmail(b), await freshManageLink(b), settings.paymentInstructions, settings.depositDueHours) })
    return c.json({ ok: true })
  })

  .post('/bookings/:id/deposit-received', async (c) => {
    const body = await parseJson(c, z.object({ method: z.string().trim().max(60).optional(), receivedAt: z.iso.datetime().optional() }))
    const receivedAt = body.receivedAt ? new Date(body.receivedAt) : new Date()
    const b = await transition(c.req.param('id'), ['accepted'], { status: 'confirmed', depositReceivedAt: receivedAt, depositMethod: body.method ?? null }, 'deposit_received', {
      method: body.method,
      receivedAt: receivedAt.toISOString(),
    })
    await notify(b.id, 'confirmed', { to: b.email, ...bookingEmails.confirmed(forEmail(b), await freshManageLink(b)) })
    return c.json({ ok: true })
  })

  .post('/bookings/:id/balance-paid', async (c) => {
    const body = await parseJson(c, z.object({ method: z.string().trim().max(60).optional() }))
    const b = await loadBooking(c.req.param('id'))
    if (!['confirmed', 'completed'].includes(b.status) || b.balancePaidAt) throw new HTTPException(409, { message: 'Nothing to record.' })
    await transition(b.id, [b.status], { balancePaidAt: new Date() }, 'balance_paid', { method: body.method })
    return c.json({ ok: true })
  })

  .post('/bookings/:id/remind-deposit', async (c) => {
    const b = await loadBooking(c.req.param('id'))
    if (b.status !== 'accepted') throw new HTTPException(409, { message: 'Only bookings waiting for a deposit get reminders.' })
    const settings = await loadSettings()
    await logEvent(db, b.id, 'deposit_reminder_sent', 'admin')
    await notify(b.id, 'deposit_reminder', { to: b.email, ...bookingEmails.accepted(forEmail(b), await freshManageLink(b), settings.paymentInstructions, settings.depositDueHours, true) })
    return c.json({ ok: true })
  })

  .post('/bookings/:id/decline', async (c) => {
    const { message } = await parseJson(c, messageBody)
    const b = await transition(c.req.param('id'), ['pending'], { status: 'declined' }, 'declined', { message })
    await notify(b.id, 'declined', { to: b.email, ...bookingEmails.declined(forEmail(b), message) })
    return c.json({ ok: true })
  })

  .post('/bookings/:id/cancel', async (c) => {
    const { message } = await parseJson(c, messageBody)
    const before = await loadBooking(c.req.param('id'))
    const depositWasPaid = before.depositReceivedAt !== null
    const b = await transition(
      before.id,
      ['pending', 'accepted', 'confirmed'],
      // Contract 2.4: when Sophia cancels after the deposit, it's refunded in full.
      { status: 'cancelled', cancelledBy: 'admin', cancelReason: message ?? null, cancelledAt: new Date(), refundDue: depositWasPaid },
      'cancelled',
      { message, refundDue: depositWasPaid },
    )
    await db.update(t.rescheduleRequests).set({ status: 'declined', decidedAt: new Date() }).where(and(eq(t.rescheduleRequests.bookingId, b.id), eq(t.rescheduleRequests.status, 'pending')))
    await notify(b.id, 'cancelled_admin', { to: b.email, ...bookingEmails.cancelledByAdmin(forEmail(b), depositWasPaid, message) })
    return c.json({ ok: true })
  })

  .post('/bookings/:id/refunded', async (c) => {
    const b = await loadBooking(c.req.param('id'))
    if (!b.refundDue || b.refundedAt) throw new HTTPException(409, { message: 'No refund is owed on this booking.' })
    await transition(b.id, [b.status], { refundedAt: new Date() }, 'refunded')
    return c.json({ ok: true })
  })

  .post('/bookings/:id/complete', async (c) => {
    await transition(c.req.param('id'), ['confirmed'], { status: 'completed' }, 'completed')
    return c.json({ ok: true })
  })

  .post('/bookings/:id/no-show', async (c) => {
    // Contract 2.8: 30 min–1 h late without notice counts as a no-show; the deposit is forfeited.
    await transition(c.req.param('id'), ['confirmed'], { status: 'no_show' }, 'no_show')
    return c.json({ ok: true })
  })

  .patch('/bookings/:id', async (c) => {
    const body = await parseJson(
      c,
      z.object({
        adminNote: z.string().max(5000).optional(),
        agreedTotal: z.number().int().positive().optional(),
        location: z.string().trim().min(2).optional(),
        shootType: z.string().trim().min(1).optional(),
      }),
    )
    const b = await loadBooking(c.req.param('id'))
    if (body.agreedTotal !== undefined && b.status !== 'accepted') throw new HTTPException(409, { message: 'The agreed total can only change while waiting for the deposit.' })
    await transition(b.id, [b.status], body, 'edited', { fields: Object.keys(body) })
    return c.json({ ok: true })
  })

  .get('/bookings/:id/contract', async (c) => {
    c.header('Cache-Control', 'no-store')
    const b = await loadBooking(c.req.param('id'))
    const [[terms], settings, profile] = await Promise.all([
      db.select().from(t.termsVersions).where(eq(t.termsVersions.id, b.termsVersionId)),
      loadSettings(),
      db.query.profile.findFirst({ where: eq(t.profile.id, 1) }),
    ])
    const data: ContractData = {
      ref: b.ref,
      clientName: b.name,
      shootType: b.shootType,
      location: b.location,
      date: b.date,
      agreedTotal: b.agreedTotal,
      depositAmount: b.depositAmount ?? settings.depositAmount,
      balance: b.agreedTotal != null ? b.agreedTotal - (b.depositAmount ?? settings.depositAmount) : null,
      packageName: b.packageName,
      packageHours: b.packageHours,
      packagePhotos: b.packagePhotos,
      addOns: b.addOns,
      includedInAll: settings.includedInAll,
      terms: { version: terms.id, bodyMd: terms.bodyMd },
      photographer: profile?.name ?? 'Sophia Sargado',
    }
    return c.json(data)
  })

  .post('/reschedules/:id/approve', async (c) => {
    const id = Number(c.req.param('id'))
    const result = await db
      .transaction(async (tx) => {
        const [r] = await tx.select().from(t.rescheduleRequests).where(and(eq(t.rescheduleRequests.id, id), eq(t.rescheduleRequests.status, 'pending')))
        if (!r) throw new HTTPException(404, { message: 'No pending request with that id' })
        const [blocked] = await tx.select().from(t.blockedDates).where(eq(t.blockedDates.date, r.toDate))
        if (blocked) throw new HTTPException(409, { message: 'That date is blocked. Unblock it first.' })
        const set = r.requiresNewDeposit
          ? // A further reschedule needs a new deposit: back to "accepted", deposit cleared (contract 2.4).
            { date: r.toDate, status: 'accepted' as const, depositReceivedAt: null, depositMethod: null, acceptedAt: new Date(), rescheduleCount: sql`${t.bookings.rescheduleCount} + 1` }
          : { date: r.toDate, rescheduleCount: sql`${t.bookings.rescheduleCount} + 1` }
        // The unique index re-checks the new date inside this transaction.
        const [b] = await tx.update(t.bookings).set(set).where(and(eq(t.bookings.id, r.bookingId), eq(t.bookings.status, 'confirmed'))).returning()
        if (!b) throw new HTTPException(409, { message: 'The booking is no longer confirmed.' })
        await tx.update(t.rescheduleRequests).set({ status: 'approved', decidedAt: new Date() }).where(eq(t.rescheduleRequests.id, id))
        await logEvent(tx, b.id, 'reschedule_approved', 'admin', { from: r.fromDate, to: r.toDate, requiresNewDeposit: r.requiresNewDeposit })
        return { b, r }
      })
      .catch((e) => {
        if (isDateTaken(e)) throw dateTaken()
        throw e
      })
    await notify(result.b.id, 'reschedule_approved', { to: result.b.email, ...bookingEmails.rescheduleApproved(forEmail(result.b), result.r.toDate, result.r.requiresNewDeposit, await freshManageLink(result.b)) })
    return c.json({ ok: true })
  })

  .post('/reschedules/:id/decline', async (c) => {
    const { message } = await parseJson(c, messageBody)
    const id = Number(c.req.param('id'))
    const r = await db.transaction(async (tx) => {
      const [r] = await tx
        .update(t.rescheduleRequests)
        .set({ status: 'declined', decidedAt: new Date() })
        .where(and(eq(t.rescheduleRequests.id, id), eq(t.rescheduleRequests.status, 'pending')))
        .returning()
      if (!r) throw new HTTPException(404, { message: 'No pending request with that id' })
      await logEvent(tx, r.bookingId, 'reschedule_declined', 'admin', { to: r.toDate, message })
      return r
    })
    const b = await loadBooking(r.bookingId)
    await notify(b.id, 'reschedule_declined', { to: b.email, ...bookingEmails.rescheduleDeclined(forEmail(b), r.toDate, message) })
    return c.json({ ok: true })
  })

  .get('/blocked-dates', async (c) => {
    c.header('Cache-Control', 'no-store')
    return c.json(await db.select({ date: t.blockedDates.date, reason: t.blockedDates.reason }).from(t.blockedDates).orderBy(asc(t.blockedDates.date)))
  })

  .put('/blocked-dates/:date', async (c) => {
    const date = parseWith(isoDate, c.req.param('date'))
    const { reason } = await parseJson(c, z.object({ reason: z.string().trim().max(200).optional() }))
    const [held] = await db.select({ ref: t.bookings.ref }).from(t.bookings).where(and(eq(t.bookings.date, date), inArray(t.bookings.status, [...HOLDS_DATE])))
    if (held) return c.json({ error: `${held.ref} is booked on that date. Cancel or move it first.` }, 409)
    await db.insert(t.blockedDates).values({ date, reason: reason ?? null }).onConflictDoUpdate({ target: t.blockedDates.date, set: { reason: reason ?? null } })
    return c.json({ ok: true })
  })

  .delete('/blocked-dates/:date', async (c) => {
    const date = parseWith(isoDate, c.req.param('date'))
    await db.delete(t.blockedDates).where(eq(t.blockedDates.date, date))
    return c.json({ ok: true })
  })

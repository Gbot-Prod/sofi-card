import { and, desc, eq } from 'drizzle-orm'
import { Hono, type Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { addDays, calcTotal, isoDate, makeBookingSchema } from '../../shared/booking.ts'
import type { ManageView } from '../../shared/bookings.ts'
import { canClientCancel, canRequestReschedule } from '../../shared/policy.ts'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { env } from '../env.ts'
import {
  adminLink,
  dateTaken,
  forEmail,
  isDateUnavailable,
  logEvent,
  makeRef,
  manageLink,
  notify,
  unavailableDates,
  type Booking,
} from '../lib/bookings.ts'
import { bookingEmails } from '../lib/email/templates/booking.ts'
import { clientIp, limitOrThrow } from '../lib/rateLimit.ts'
import { hashToken, randomToken, safeEqualHex } from '../lib/tokens.ts'
import { parseJson, parseWith } from '../lib/validate.ts'
import { loadSettings } from './admin/content.ts'
import { loadContent } from './content.ts'

const HOUR = 3600_000

/** Finds a booking by ref and manage token. Wrong ref or token: 404, so refs can't be probed. */
async function byManageToken(ref: string, token: string | undefined) {
  if (!token) throw new HTTPException(404, { message: 'Booking not found' })
  const [b] = await db.select().from(t.bookings).where(eq(t.bookings.ref, ref.toUpperCase()))
  if (!b || !safeEqualHex(b.manageTokenHash, hashToken(token))) throw new HTTPException(404, { message: 'Booking not found' })
  return b
}

async function pendingRescheduleFor(bookingId: string) {
  const [r] = await db
    .select()
    .from(t.rescheduleRequests)
    .where(and(eq(t.rescheduleRequests.bookingId, bookingId), eq(t.rescheduleRequests.status, 'pending')))
    .orderBy(desc(t.rescheduleRequests.createdAt))
  return r ?? null
}

async function manageView(b: Booking): Promise<ManageView> {
  const [settings, pending, profile] = await Promise.all([
    loadSettings(),
    pendingRescheduleFor(b.id),
    db.query.profile.findFirst({ where: eq(t.profile.id, 1) }),
  ])
  const depositReceived = b.depositReceivedAt !== null
  return {
    ref: b.ref,
    status: b.status,
    date: b.date,
    shootType: b.shootType,
    location: b.location,
    packageName: b.packageName,
    addOns: b.addOns,
    estTotalMin: b.estTotalMin,
    estTotalMax: b.estTotalMax,
    agreedTotal: b.agreedTotal,
    depositAmount: b.depositAmount,
    depositReceived,
    balance: depositReceived && b.agreedTotal != null ? b.agreedTotal - (b.depositAmount ?? 0) : null,
    pendingReschedule: pending ? { toDate: pending.toDate, requiresNewDeposit: pending.requiresNewDeposit } : null,
    actions: {
      cancel: canClientCancel(b.status, settings),
      reschedule: canRequestReschedule({ status: b.status, date: b.date, rescheduleCount: b.rescheduleCount, hasPendingRequest: !!pending }, settings),
    },
    rescheduleNoticeHours: settings.rescheduleNoticeHours,
    contact: { email: profile?.email ?? '', phone: profile?.phone ?? '' },
  }
}

const manageLimit = (c: Context) => limitOrThrow(`manage:${clientIp(c)}`, 20, HOUR)

export const bookingRoutes = new Hono()
  .get('/availability', async (c) => {
    const q = parseWith(z.object({ from: isoDate, to: isoDate }), c.req.query())
    if (q.to < q.from) throw new HTTPException(400, { message: '`to` is before `from`' })
    if (q.to > addDays(q.from, 186)) throw new HTTPException(400, { message: 'Ask for six months at most' })
    c.header('Cache-Control', 'no-store')
    return c.json({ unavailable: await unavailableDates(q.from, q.to) })
  })

  .post('/bookings', async (c) => {
    const ip = clientIp(c)
    limitOrThrow(`book:${ip}`, 5, HOUR)

    const raw = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!raw) throw new HTTPException(400, { message: 'Invalid JSON' })
    // Honeypot: people never see the "company" field; bots fill it in. Pretend it worked.
    if (typeof raw.company === 'string' && raw.company.trim()) return c.json({ ref: makeRef() }, 201)

    const content = await loadContent()
    const parsed = makeBookingSchema(content).safeParse(raw)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      throw new HTTPException(400, { message: issue.message })
    }
    const data = parsed.data
    if (data.termsVersion !== content.terms.version)
      return c.json({ error: 'The terms were just updated. Please review them and send again.', code: 'stale_terms' }, 409)
    if (await isDateUnavailable(data.date)) return c.json({ error: 'That date was just taken. Please pick another.', code: 'date_taken' }, 409)

    // The server's own total; anything the client sent is ignored.
    const total = calcTotal(content, data.packageId, data.addOns)
    const pkg = total.pkg!
    const token = randomToken()

    const booking = await db.transaction(async (tx) => {
      let row: Booking | undefined
      for (let attempt = 0; !row && attempt < 5; attempt++) {
        ;[row] = await tx
          .insert(t.bookings)
          .values({
            ref: makeRef(),
            date: data.date,
            shootType: data.shootType,
            location: data.location,
            name: data.name,
            email: data.email.toLowerCase(),
            phone: data.phone,
            notes: data.notes,
            portfolioOptOut: data.portfolioOptOut,
            termsVersionId: content.terms.version,
            packageId: pkg.id,
            packageName: pkg.name,
            packagePrice: pkg.price,
            packageHours: pkg.hours,
            packagePhotos: pkg.photos,
            addOns: total.chosen.map((a) => ({ id: a.id, name: a.name, price: a.price, priceMax: a.priceMax ?? null, unit: a.unit ?? null, qty: a.qty })),
            estTotalMin: total.min,
            estTotalMax: total.max,
            manageTokenHash: hashToken(token),
            createdIp: ip,
          })
          .onConflictDoNothing({ target: t.bookings.ref })
          .returning()
      }
      if (!row) throw new Error('Could not generate a booking reference')
      await logEvent(tx, row.id, 'created', 'client', { estTotalMin: total.min, estTotalMax: total.max, termsVersion: content.terms.version })
      return row
    })

    const e = forEmail(booking)
    await Promise.all([
      notify(booking.id, 'new_request_admin', { to: env.ADMIN_EMAIL, replyTo: booking.email, ...bookingEmails.newRequestToAdmin(e, adminLink(booking.id)) }),
      notify(booking.id, 'request_received', { to: booking.email, ...bookingEmails.requestReceived(e, manageLink(booking.ref, token), content.depositAmount) }),
    ])
    return c.json({ ref: booking.ref }, 201)
  })

  .get('/bookings/:ref', async (c) => {
    manageLimit(c)
    c.header('Cache-Control', 'no-store')
    c.header('X-Robots-Tag', 'noindex')
    const b = await byManageToken(c.req.param('ref'), c.req.query('t'))
    return c.json(await manageView(b))
  })

  .post('/bookings/:ref/cancel', async (c) => {
    manageLimit(c)
    const body = await parseJson(c, z.object({ t: z.string(), reason: z.string().trim().max(1000).optional(), confirmForfeit: z.boolean().optional() }))
    const b = await byManageToken(c.req.param('ref'), body.t)
    const settings = await loadSettings()
    const check = canClientCancel(b.status, settings)
    if (!check.allowed) return c.json({ error: check.reason }, 409)
    if (check.forfeitsDeposit && !body.confirmForfeit) return c.json({ error: check.warning, code: 'confirm_forfeit' }, 409)

    const depositWasPaid = b.depositReceivedAt !== null
    const [updated] = await db.transaction(async (tx) => {
      const rows = await tx
        .update(t.bookings)
        .set({ status: 'cancelled', cancelledBy: 'client', cancelReason: body.reason ?? null, cancelledAt: new Date() })
        .where(and(eq(t.bookings.id, b.id), eq(t.bookings.status, b.status)))
        .returning()
      if (!rows.length) throw new HTTPException(409, { message: 'This booking just changed. Refresh and try again.' })
      await tx.update(t.rescheduleRequests).set({ status: 'declined', decidedAt: new Date() }).where(and(eq(t.rescheduleRequests.bookingId, b.id), eq(t.rescheduleRequests.status, 'pending')))
      await logEvent(tx, b.id, 'cancelled', 'client', { reason: body.reason, depositForfeited: depositWasPaid })
      return rows
    })

    const e = forEmail(updated)
    await Promise.all([
      notify(b.id, 'cancelled_client_admin', { to: env.ADMIN_EMAIL, replyTo: b.email, ...bookingEmails.cancelledByClientToAdmin(e, depositWasPaid, body.reason, adminLink(b.id)) }),
      notify(b.id, 'cancelled_client', { to: b.email, ...bookingEmails.cancelledByClient(e, depositWasPaid) }),
    ])
    return c.json(await manageView(updated))
  })

  .post('/bookings/:ref/reschedule', async (c) => {
    manageLimit(c)
    const body = await parseJson(c, z.object({ t: z.string(), toDate: isoDate, acknowledgeNewDeposit: z.boolean().optional() }))
    const b = await byManageToken(c.req.param('ref'), body.t)
    const settings = await loadSettings()
    const pending = await pendingRescheduleFor(b.id)
    const check = canRequestReschedule({ status: b.status, date: b.date, rescheduleCount: b.rescheduleCount, hasPendingRequest: !!pending }, settings)
    if (!check.allowed) return c.json({ error: check.reason }, 409)
    if (check.requiresNewDeposit && !body.acknowledgeNewDeposit) return c.json({ error: check.warning, code: 'confirm_new_deposit' }, 409)
    if (body.toDate === b.date) throw new HTTPException(400, { message: 'Pick a different date' })
    if (await isDateUnavailable(body.toDate)) throw dateTaken()

    await db.transaction(async (tx) => {
      await tx.insert(t.rescheduleRequests).values({ bookingId: b.id, fromDate: b.date, toDate: body.toDate, requiresNewDeposit: check.requiresNewDeposit })
      await logEvent(tx, b.id, 'reschedule_requested', 'client', { from: b.date, to: body.toDate, requiresNewDeposit: check.requiresNewDeposit })
    })
    await notify(b.id, 'reschedule_requested', { to: env.ADMIN_EMAIL, replyTo: b.email, ...bookingEmails.rescheduleRequested(forEmail(b), body.toDate, check.requiresNewDeposit, adminLink(b.id)) })
    return c.json(await manageView(b))
  })

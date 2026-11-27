// Full booking lifecycle against the local database. Skipped without DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

try {
  process.loadEnvFile()
} catch {
  // No .env.
}

type Mail = { to: string; subject: string; text: string }
const sent: Mail[] = []
vi.mock('../lib/email/index.ts', () => ({ sendEmail: async (e: Mail) => void sent.push(e) }))

describe.skipIf(!process.env.DATABASE_URL)('booking lifecycle', async () => {
  const { app } = await import('../app.ts')
  const { env } = await import('../env.ts')
  const { db } = await import('../db/client.ts')
  const t = await import('../db/schema.ts')
  const { inArray } = await import('drizzle-orm')
  const { _resetRateLimits } = await import('../lib/rateLimit.ts')
  const { addDays, minBookingDate } = await import('../../shared/booking.ts')

  const origin = env.PUBLIC_URL
  let cookie = ''
  const created: string[] = []
  const base = addDays(minBookingDate(), 40) // well past the 120 h notice window
  let content: { terms: { version: number } }

  const req = (method: string, path: string, body?: unknown, auth = false) =>
    app.request(path, {
      method,
      headers: { 'Content-Type': 'application/json', Origin: origin, ...(auth ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const admin = (method: string, path: string, body?: unknown) => req(method, `/api/admin${path}`, body ?? (method === 'GET' ? undefined : {}), true)

  const form = (date: string, extra: Record<string, unknown> = {}) => ({
    packageId: 'starter',
    addOns: { person: 2 },
    date,
    shootType: 'creative',
    name: 'Ana Cruz',
    email: 'ana@example.com',
    phone: '+63 917 123 4567',
    location: 'BGC, Taguig',
    notes: 'Golden hour please',
    portfolioOptOut: true,
    agreeTerms: true,
    termsVersion: content.terms.version,
    company: '',
    ...extra,
  })

  /** Creates a booking and returns its ref, id and manage token (from the client's email). */
  async function book(date: string, extra: Record<string, unknown> = {}) {
    _resetRateLimits() // 5 requests per IP per hour would otherwise stop the test
    sent.length = 0
    const res = await req('POST', '/api/bookings', form(date, extra))
    expect(res.status).toBe(201)
    const { ref } = await res.json()
    const mail = sent.find((m) => m.to === 'ana@example.com')!
    const token = decodeURIComponent(mail.text.match(/\?t=([^\s]+)/)![1])
    const [row] = await db.select().from(t.bookings).where(inArray(t.bookings.ref, [ref]))
    created.push(row.id)
    return { ref, id: row.id, token, row }
  }
  const latestToken = (to = 'ana@example.com') => decodeURIComponent([...sent].reverse().find((m) => m.to === to && /\?t=/.test(m.text))!.text.match(/\?t=([^\s]+)/)![1])

  beforeAll(async () => {
    _resetRateLimits()
    content = await (await app.request('/api/content')).json()
    sent.length = 0
    await req('POST', '/api/auth/request', { email: env.ADMIN_EMAIL })
    const token = decodeURIComponent(sent[0].text.match(/token=([^\s]+)/)![1])
    cookie = (await req('POST', '/api/auth/verify', { token })).headers.get('set-cookie')!.split(';')[0]
  })

  afterAll(async () => {
    if (created.length) await db.delete(t.bookings).where(inArray(t.bookings.id, created))
    await db.delete(t.blockedDates).where(inArray(t.blockedDates.date, [addDays(base, 9)]))
  })

  it('saves a request with the terms version, opt-out and a server-computed total; emails both sides', async () => {
    const { row } = await book(base, { estTotalMin: 1, estTotalMax: 1 })
    expect(row.status).toBe('pending')
    expect(row.termsVersionId).toBe(content.terms.version)
    expect(row.portfolioOptOut).toBe(true)
    expect([row.estTotalMin, row.estTotalMax]).toEqual([4500 + 1000, 4500 + 1000]) // tampered estimate ignored
    expect(sent.map((m) => m.to).sort()).toEqual(['ana@example.com', env.ADMIN_EMAIL].sort())
  })

  it('refuses stale terms, honeypot gets a fake 201, wrong token is a 404', async () => {
    expect((await req('POST', '/api/bookings', form(addDays(base, 1), { termsVersion: 999 }))).status).toBe(409)
    expect((await req('POST', '/api/bookings', form(addDays(base, 1), { company: 'Spam Inc' }))).status).toBe(201)
    const { ref } = await book(addDays(base, 1))
    expect((await app.request(`/api/bookings/${ref}?t=wrong-token-value`)).status).toBe(404)
  })

  it('accept holds the date, a second accept for that date fails, deposit confirms with the right balance', async () => {
    const date = addDays(base, 2)
    const a = await book(date)
    const b = await book(date)
    expect((await admin('POST', `/bookings/${a.id}/accept`, { agreedTotal: 6000 })).status).toBe(200)
    expect(sent.at(-1)!.text).toMatch(/₱500/)

    const avail = await (await app.request(`/api/availability?from=${date}&to=${date}`)).json()
    expect(avail.unavailable).toContain(date)
    expect((await admin('POST', `/bookings/${b.id}/accept`, { agreedTotal: 6000 })).status).toBe(409)

    expect((await admin('POST', `/bookings/${a.id}/deposit-received`, { method: 'GCash' })).status).toBe(200)
    const confirmed = sent.at(-1)!
    expect(confirmed.subject).toMatch(/You're booked/)
    expect(confirmed.text).toMatch(/Balance, due on or before the shoot: ₱5,500/)

    const view = await (await app.request(`/api/bookings/${a.ref}?t=${encodeURIComponent(latestToken())}`)).json()
    expect(view.status).toBe('confirmed')
    expect(view.balance).toBe(5500)
  })

  it('reschedule: once free, second needs a new deposit; approval moves the date atomically', async () => {
    const a = await book(addDays(base, 3))
    await admin('POST', `/bookings/${a.id}/accept`, { agreedTotal: 5500 })
    await admin('POST', `/bookings/${a.id}/deposit-received`, {})
    let token = latestToken()

    const first = await req('POST', `/api/bookings/${a.ref}/reschedule`, { t: token, toDate: addDays(base, 4) })
    expect(first.status).toBe(200)
    expect((await first.json()).pendingReschedule).toEqual({ toDate: addDays(base, 4), requiresNewDeposit: false })
    // Only one pending request at a time.
    expect((await req('POST', `/api/bookings/${a.ref}/reschedule`, { t: token, toDate: addDays(base, 5) })).status).toBe(409)

    const detail = await (await admin('GET', `/bookings/${a.id}`)).json()
    expect((await admin('POST', `/reschedules/${detail.reschedules[0].id}/approve`)).status).toBe(200)
    token = latestToken()
    let view = await (await app.request(`/api/bookings/${a.ref}?t=${encodeURIComponent(token)}`)).json()
    expect(view.date).toBe(addDays(base, 4))

    // Second reschedule: needs explicit acknowledgement, then goes back to "accepted" on approval.
    expect((await req('POST', `/api/bookings/${a.ref}/reschedule`, { t: token, toDate: addDays(base, 6) })).status).toBe(409)
    expect((await req('POST', `/api/bookings/${a.ref}/reschedule`, { t: token, toDate: addDays(base, 6), acknowledgeNewDeposit: true })).status).toBe(200)
    const d2 = await (await admin('GET', `/bookings/${a.id}`)).json()
    await admin('POST', `/reschedules/${d2.reschedules[0].id}/approve`)
    view = await (await app.request(`/api/bookings/${a.ref}?t=${encodeURIComponent(latestToken())}`)).json()
    expect(view.status).toBe('accepted')
    expect(view.depositReceived).toBe(false)
  })

  it('refuses a reschedule under 120 h', async () => {
    const soon = addDays(minBookingDate(), 2)
    const a = await book(soon)
    await admin('POST', `/bookings/${a.id}/accept`, { agreedTotal: 5500 })
    await admin('POST', `/bookings/${a.id}/deposit-received`, {})
    const res = await req('POST', `/api/bookings/${a.ref}/reschedule`, { t: latestToken(), toDate: addDays(soon, 20) })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/deposit is forfeited/)
  })

  it('client cancel: free before deposit, needs forfeit confirmation after', async () => {
    const p = await book(addDays(base, 7))
    expect((await req('POST', `/api/bookings/${p.ref}/cancel`, { t: p.token })).status).toBe(200)

    const c = await book(addDays(base, 8))
    await admin('POST', `/bookings/${c.id}/accept`, { agreedTotal: 5500 })
    await admin('POST', `/bookings/${c.id}/deposit-received`, {})
    const tok = latestToken()
    const first = await req('POST', `/api/bookings/${c.ref}/cancel`, { t: tok })
    expect(first.status).toBe(409)
    expect((await first.json()).code).toBe('confirm_forfeit')
    expect((await req('POST', `/api/bookings/${c.ref}/cancel`, { t: tok, confirmForfeit: true })).status).toBe(200)
    const avail = await (await app.request(`/api/availability?from=${addDays(base, 8)}&to=${addDays(base, 8)}`)).json()
    expect(avail.unavailable).toEqual([])
  })

  it('admin cancel after the deposit sets refund_due until marked refunded; blocking a held date is refused', async () => {
    const date = addDays(base, 9)
    const a = await book(date)
    await admin('POST', `/bookings/${a.id}/accept`, { agreedTotal: 5500 })
    expect((await admin('PUT', `/blocked-dates/${date}`, {})).status).toBe(409)
    await admin('POST', `/bookings/${a.id}/deposit-received`, {})
    await admin('POST', `/bookings/${a.id}/cancel`, { message: 'Family emergency' })
    expect(sent.at(-1)!.text).toMatch(/refunded in full/)
    let d = await (await admin('GET', `/bookings/${a.id}`)).json()
    expect([d.status, d.refundDue, d.refunded]).toEqual(['cancelled', true, false])
    await admin('POST', `/bookings/${a.id}/refunded`)
    d = await (await admin('GET', `/bookings/${a.id}`)).json()
    expect(d.refunded).toBe(true)
    expect(d.events.map((e: { type: string }) => e.type)).toEqual(expect.arrayContaining(['created', 'accepted', 'deposit_received', 'cancelled', 'refunded']))

    expect((await admin('PUT', `/blocked-dates/${date}`, { reason: 'Holiday' })).status).toBe(200)
    expect((await app.request(`/api/availability?from=${date}&to=${date}`).then((r) => r.json())).unavailable).toEqual([date])
  })

  it('completes, and the contract has every field', async () => {
    const a = await book(addDays(base, 10))
    await admin('POST', `/bookings/${a.id}/accept`, { agreedTotal: 6000 })
    await admin('POST', `/bookings/${a.id}/deposit-received`, {})
    const k = await (await admin('GET', `/bookings/${a.id}/contract`)).json()
    expect(k).toMatchObject({ clientName: 'Ana Cruz', shootType: 'creative', location: 'BGC, Taguig', agreedTotal: 6000, depositAmount: 500, balance: 5500, packageHours: 2, packagePhotos: 50 })
    expect(k.addOns[0]).toMatchObject({ id: 'person', qty: 2 })
    expect(k.terms.bodyMd).toMatch(/2\.1 Payment Schedule/)
    expect((await admin('POST', `/bookings/${a.id}/complete`)).status).toBe(200)
    // A package a booking uses can't be deleted.
    expect((await admin('DELETE', '/packages/starter')).status).toBe(409)
  })
})

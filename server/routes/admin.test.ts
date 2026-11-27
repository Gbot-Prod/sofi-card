// Needs a migrated, seeded local database (DATABASE_URL in .env); skipped otherwise.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

try {
  process.loadEnvFile()
} catch {
  // No .env.
}

const sent: { to: string; text: string }[] = []
vi.mock('../lib/email/index.ts', () => ({
  sendEmail: async (e: { to: string; text: string }) => {
    sent.push(e)
  },
}))

describe.skipIf(!process.env.DATABASE_URL)('admin auth and editing', async () => {
  const { app } = await import('../app.ts')
  const { env } = await import('../env.ts')
  const { db } = await import('../db/client.ts')
  const t = await import('../db/schema.ts')
  const { gt } = await import('drizzle-orm')
  const { _resetRateLimits } = await import('../lib/rateLimit.ts')

  const origin = env.PUBLIC_URL
  const json = (body: unknown, headers: Record<string, string> = {}) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
    body: JSON.stringify(body),
  })
  let cookie = ''
  let startTermsVersion = 0

  beforeAll(async () => {
    _resetRateLimits()
    const res = await app.request('/api/content')
    startTermsVersion = (await res.json()).terms.version
  })
  afterAll(async () => {
    await db.delete(t.termsVersions).where(gt(t.termsVersions.id, startTermsVersion))
  })

  it('gives a non-admin email the same answer and sends nothing', async () => {
    const res = await app.request('/api/auth/request', json({ email: 'someone@else.com' }))
    expect(res.status).toBe(200)
    expect((await res.json()).message).toMatch(/link is on its way/)
    expect(sent).toHaveLength(0)
  })

  it('signs the admin in with a one-time link', async () => {
    const res = await app.request('/api/auth/request', json({ email: env.ADMIN_EMAIL.toUpperCase() }))
    expect(res.status).toBe(200)
    expect(sent).toHaveLength(1)
    const token = decodeURIComponent(sent[0].text.match(/token=([^\s]+)/)![1])

    const ok = await app.request('/api/auth/verify', json({ token }))
    expect(ok.status).toBe(200)
    cookie = ok.headers.get('set-cookie')!.split(';')[0]
    expect(cookie).toMatch(/^sid=/)

    const again = await app.request('/api/auth/verify', json({ token }))
    expect(again.status).toBe(400)

    const me = await app.request('/api/auth/me', { headers: { Cookie: cookie } })
    expect(await me.json()).toEqual({ email: env.ADMIN_EMAIL })
  })

  it('rejects admin calls without a cookie (401) or with the wrong Origin (403)', async () => {
    expect((await app.request('/api/admin/content')).status).toBe(401)
    const bad = await app.request('/api/admin/terms', json({ bodyMd: 'x'.repeat(30) }, { Cookie: cookie, Origin: 'https://evil.example' }))
    expect(bad.status).toBe(403)
  })

  it('edits show on the public content', async () => {
    const admin = await (await app.request('/api/admin/content', { headers: { Cookie: cookie } })).json()
    const pkg = admin.packages[0]
    const patch = (price: number) =>
      app.request(`/api/admin/packages/${pkg.id}`, { ...json({ price }, { Cookie: cookie }), method: 'PATCH' })
    expect((await patch(pkg.price + 1)).status).toBe(200)
    const pub = await (await app.request('/api/content')).json()
    expect(pub.packages[0].price).toBe(pkg.price + 1)
    await patch(pkg.price)
  })

  it('editing the terms creates a new version that /api/content serves', async () => {
    const res = await app.request('/api/admin/terms', json({ bodyMd: '## 2.1 Test\n\n- Changed wording for the test.' }, { Cookie: cookie }))
    expect(res.status).toBe(201)
    const { version } = await res.json()
    expect(version).toBeGreaterThan(startTermsVersion)
    const pub = await (await app.request('/api/content')).json()
    expect(pub.terms.version).toBe(version)
  })

  it('validates settings per key', async () => {
    const put = (value: unknown) =>
      app.request('/api/admin/settings/depositAmount', { ...json({ value }, { Cookie: cookie }), method: 'PUT' })
    expect((await put('lots')).status).toBe(400)
    expect((await put(500)).status).toBe(200)
  })

  it('logs out', async () => {
    await app.request('/api/auth/logout', json({}, { Cookie: cookie }))
    expect((await app.request('/api/admin/content', { headers: { Cookie: cookie } })).status).toBe(401)
  })
})

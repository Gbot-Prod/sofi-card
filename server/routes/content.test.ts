// Needs a seeded database (DATABASE_URL in .env); skipped otherwise.
import { describe, expect, it } from 'vitest'
import { seedContent } from '../../src/data/site.ts'

try {
  process.loadEnvFile()
} catch {
  // No .env.
}

describe.skipIf(!process.env.DATABASE_URL)('GET /api/content', () => {
  it('deep-equals seedContent on a freshly seeded database', async () => {
    const { app } = await import('../app.ts')
    const res = await app.request('/api/content')
    expect(res.status).toBe(200)
    expect(res.headers.get('etag')).toMatch(/^W\//)
    expect(res.headers.get('cache-control')).toBe('no-cache')
    expect(await res.json()).toEqual(JSON.parse(JSON.stringify(seedContent)))
  })

  it('answers the health check and JSON 404s', async () => {
    const { app } = await import('../app.ts')
    expect(await (await app.request('/api/health')).json()).toEqual({ ok: true })
    const missing = await app.request('/api/nope')
    expect(missing.status).toBe(404)
    expect(await missing.json()).toEqual({ error: 'Not found' })
  })
})

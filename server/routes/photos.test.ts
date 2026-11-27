// Needs the local DB and a local S3 (S3Mock: docker run -d --name sofi-s3 -p 9100:9090 -e initialBuckets=sofi-photos adobe/s3mock).
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

try {
  process.loadEnvFile()
} catch {
  // No .env.
}

const sent: { text: string }[] = []
vi.mock('../lib/email/index.ts', () => ({ sendEmail: async (e: { text: string }) => void sent.push(e) }))

describe.skipIf(!process.env.DATABASE_URL || !process.env.S3_ENDPOINT)('photo uploads', async () => {
  const { app } = await import('../app.ts')
  const { env } = await import('../env.ts')
  const { db } = await import('../db/client.ts')
  const t = await import('../db/schema.ts')
  const { eq } = await import('drizzle-orm')
  const { _resetRateLimits } = await import('../lib/rateLimit.ts')

  let cookie = ''
  let photoId = ''
  let categoryId = 0
  const headers = () => ({ Cookie: cookie, Origin: env.PUBLIC_URL })

  // A 3000×2000 JPEG with GPS EXIF and a "rotate 90°" orientation flag.
  const phonePhoto = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 194, g: 37, b: 92 } } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExifMerge({ IFD0: { Make: 'TestPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '14/1 33/1 0/1' } })
    .toBuffer()

  it('fixture really has GPS and a rotate flag', async () => {
    const meta = await sharp(phonePhoto).metadata()
    expect(meta.orientation).toBe(6)
    expect(meta.exif?.includes(Buffer.from('GPS'))).toBeDefined()
  })

  beforeAll(async () => {
    _resetRateLimits()
    sent.length = 0
    const post = (path: string, body: unknown) =>
      app.request(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: env.PUBLIC_URL }, body: JSON.stringify(body) })
    await post('/api/auth/request', { email: env.ADMIN_EMAIL })
    const token = decodeURIComponent(sent[0].text.match(/token=([^\s]+)/)![1])
    cookie = (await post('/api/auth/verify', { token })).headers.get('set-cookie')!.split(';')[0]
    const [cat] = await db.select().from(t.photoCategories).limit(1)
    categoryId = cat.id
  })

  afterAll(async () => {
    await db.update(t.profile).set({ heroPhotoId: null }).where(eq(t.profile.id, 1))
    if (photoId) await app.request(`/api/admin/photos/${photoId}`, { method: 'DELETE', headers: headers() })
  })

  const upload = (buf: Buffer, name = 'phone.jpg') => {
    const form = new FormData()
    form.set('file', new File([new Uint8Array(buf)], name, { type: 'image/jpeg' }))
    form.set('categoryId', String(categoryId))
    form.set('alt', 'Test photo')
    return app.request('/api/admin/photos', { method: 'POST', headers: headers(), body: form })
  }

  it('stores three WebP sizes, rotated, with no EXIF or GPS', async () => {
    const res = await upload(phonePhoto)
    expect(res.status).toBe(201)
    const photo = await res.json()
    photoId = photo.id
    // Orientation 6 means the stored image is portrait.
    expect([photo.width, photo.height]).toEqual([2000, 3000])

    for (const [variant, width] of [['thumb', 480], ['md', 1280], ['lg', 2000]] as const) {
      const img = await app.request(`/img/${photoId}/${variant}`)
      expect(img.status).toBe(200)
      expect(img.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
      const meta = await sharp(Buffer.from(await img.arrayBuffer())).metadata()
      expect(meta.format).toBe('webp')
      expect(meta.width).toBe(width)
      expect(meta.exif).toBeUndefined()
    }
  })

  it('refuses duplicates and non-images', async () => {
    expect((await upload(phonePhoto)).status).toBe(409)
    expect((await upload(Buffer.from('not an image'), 'x.jpg')).status).toBe(415)
  })

  it('shows on the public content, and the hero photo cannot be deleted', async () => {
    const put = await app.request('/api/admin/profile/photos', {
      method: 'PUT',
      headers: { ...headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ heroPhotoId: photoId }),
    })
    expect(put.status).toBe(200)
    const pub = await (await app.request('/api/content')).json()
    expect(pub.photos.map((p: { id: string }) => p.id)).toContain(photoId)
    expect(pub.heroPhoto.id).toBe(photoId)
    expect(pub.categories.length).toBeGreaterThan(0)

    const del = await app.request(`/api/admin/photos/${photoId}`, { method: 'DELETE', headers: headers() })
    expect(del.status).toBe(409)
  })

  it('404s unknown images', async () => {
    expect((await app.request('/img/00000000-0000-4000-8000-000000000000/md')).status).toBe(404)
    expect((await app.request('/img/nope/md')).status).toBe(404)
  })
})

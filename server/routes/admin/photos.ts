import { asc, eq, inArray, max, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import {
  categoryCreateSchema,
  orderSchema,
  photoPatchSchema,
  profilePhotosSchema,
  type AdminGallery,
} from '../../../shared/admin.ts'
import { db } from '../../db/client.ts'
import * as t from '../../db/schema.ts'
import { processImage, VARIANTS, variantKey, type Variant } from '../../lib/images.ts'
import { photoInUse, photoSrc } from '../../lib/photos.ts'
import type { AdminEnv } from '../../lib/session.ts'
import { deleteObjects, putObject, storageConfigured } from '../../lib/storage.ts'
import { isUniqueViolation } from '../../lib/pgError.ts'
import { parseJson } from '../../lib/validate.ts'

const uuid = z.uuid()
const variantKeys = (id: string) => (Object.keys(VARIANTS) as Variant[]).map((v) => variantKey(id, v))

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || `category-${Date.now().toString(36)}`

/** Stores one processed upload and inserts its row. Shared with the import script. */
export async function storePhoto(input: Buffer, categoryId: number, alt: string) {
  const img = await processImage(input)
  const [dupe] = await db.select({ id: t.photos.id }).from(t.photos).where(eq(t.photos.sourceHash, img.sourceHash))
  if (dupe) return { duplicate: true as const, id: dupe.id }

  const id = crypto.randomUUID()
  await Promise.all((Object.keys(img.variants) as Variant[]).map((v) => putObject(variantKey(id, v), img.variants[v], 'image/webp')))
  const [{ last }] = await db.select({ last: max(t.photos.sort) }).from(t.photos).where(eq(t.photos.categoryId, categoryId))
  try {
    const [row] = await db
      .insert(t.photos)
      .values({ id, categoryId, alt, width: img.width, height: img.height, dominantColor: img.dominantColor, sourceHash: img.sourceHash, sort: (last ?? -1) + 1 })
      .returning()
    return { duplicate: false as const, row }
  } catch (e) {
    await deleteObjects(variantKeys(id)).catch(() => {})
    throw e
  }
}

export const adminPhotoRoutes = new Hono<AdminEnv>()
  .get('/photos', async (c) => {
    c.header('Cache-Control', 'no-store')
    const [cats, rows, profile] = await Promise.all([
      db.select().from(t.photoCategories).orderBy(asc(t.photoCategories.sort), asc(t.photoCategories.id)),
      db.select().from(t.photos).orderBy(asc(t.photos.sort), asc(t.photos.createdAt)),
      db.query.profile.findFirst({ where: eq(t.profile.id, 1) }),
    ])
    const counts = new Map<number, number>()
    for (const r of rows) counts.set(r.categoryId, (counts.get(r.categoryId) ?? 0) + 1)
    const body: AdminGallery = {
      storageReady: storageConfigured(),
      categories: cats.map((cat) => ({ id: cat.id, slug: cat.slug, name: cat.name, coverPhotoId: cat.coverPhotoId, count: counts.get(cat.id) ?? 0 })),
      photos: rows.map((r) => ({ id: r.id, categoryId: r.categoryId, alt: r.alt, width: r.width, height: r.height, color: r.dominantColor, active: r.active, src: photoSrc(r.id) })),
      heroPhotoId: profile?.heroPhotoId ?? null,
      avatarPhotoId: profile?.avatarPhotoId ?? null,
    }
    return c.json(body)
  })

  // One file per request so phones can show progress and retry a single photo.
  .post('/photos', async (c) => {
    const form = await c.req.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File)) throw new HTTPException(400, { message: 'Attach a photo' })
    const categoryId = Number(form!.get('categoryId'))
    const alt = String(form!.get('alt') ?? '').trim().slice(0, 300)
    const [cat] = await db.select().from(t.photoCategories).where(eq(t.photoCategories.id, categoryId))
    if (!cat) throw new HTTPException(400, { message: 'Pick a category' })

    const result = await storePhoto(Buffer.from(await file.arrayBuffer()), categoryId, alt)
    if (result.duplicate) return c.json({ error: 'This photo is already in the gallery.', id: result.id }, 409)
    const r = result.row
    return c.json({ id: r.id, categoryId: r.categoryId, alt: r.alt, width: r.width, height: r.height, color: r.dominantColor, active: r.active, src: photoSrc(r.id) }, 201)
  })

  .patch('/photos/:id', async (c) => {
    const id = c.req.param('id')
    if (!uuid.safeParse(id).success) throw new HTTPException(404, { message: 'Not found' })
    const data = await parseJson(c, photoPatchSchema)
    if (data.active === false) {
      const inUse = await photoInUse(id)
      if (inUse) return c.json({ error: `Can't hide it: ${inUse}` }, 409)
    }
    const [row] = await db.update(t.photos).set(data).where(eq(t.photos.id, id)).returning()
    if (!row) throw new HTTPException(404, { message: 'Not found' })
    return c.json({ ok: true })
  })

  .delete('/photos/:id', async (c) => {
    const id = c.req.param('id')
    if (!uuid.safeParse(id).success) throw new HTTPException(404, { message: 'Not found' })
    const inUse = await photoInUse(id)
    if (inUse) return c.json({ error: `Can't delete: ${inUse}` }, 409)
    const [row] = await db.delete(t.photos).where(eq(t.photos.id, id)).returning()
    if (!row) throw new HTTPException(404, { message: 'Not found' })
    await deleteObjects(variantKeys(id)).catch((e) => console.error(JSON.stringify({ level: 'error', msg: 'bucket delete failed', id, err: String(e) })))
    return c.json({ ok: true })
  })

  .put('/photos/order', async (c) => {
    const { ids } = await parseJson(c, orderSchema)
    const list = ids.map(String)
    if (!list.every((id) => uuid.safeParse(id).success)) throw new HTTPException(400, { message: 'Bad id' })
    await db
      .update(t.photos)
      .set({ sort: sql`array_position(${sql.param(list)}::uuid[], ${t.photos.id}) - 1` })
      .where(inArray(t.photos.id, list))
    return c.json({ ok: true })
  })

  .post('/categories', async (c) => {
    const { name } = await parseJson(c, categoryCreateSchema)
    const [{ last }] = await db.select({ last: max(t.photoCategories.sort) }).from(t.photoCategories)
    try {
      const [row] = await db.insert(t.photoCategories).values({ name, slug: slugify(name), sort: (last ?? -1) + 1 }).returning()
      return c.json(row, 201)
    } catch (e) {
      if (isUniqueViolation(e)) throw new HTTPException(409, { message: 'There is already a category with that name' })
      throw e
    }
  })

  .patch('/categories/:id', async (c) => {
    const { name } = await parseJson(c, categoryCreateSchema)
    const [row] = await db.update(t.photoCategories).set({ name }).where(eq(t.photoCategories.id, Number(c.req.param('id')))).returning()
    if (!row) throw new HTTPException(404, { message: 'Not found' })
    return c.json({ ok: true })
  })

  .delete('/categories/:id', async (c) => {
    const id = Number(c.req.param('id'))
    const [used] = await db.select({ id: t.photos.id }).from(t.photos).where(eq(t.photos.categoryId, id)).limit(1)
    if (used) return c.json({ error: 'Move or delete its photos first.' }, 409)
    await db.delete(t.photoCategories).where(eq(t.photoCategories.id, id))
    return c.json({ ok: true })
  })

  .put('/categories/order', async (c) => {
    const { ids } = await parseJson(c, orderSchema)
    const list = ids.map(Number)
    await db
      .update(t.photoCategories)
      .set({ sort: sql`array_position(${sql.param(list)}::int[], ${t.photoCategories.id}) - 1` })
      .where(inArray(t.photoCategories.id, list))
    return c.json({ ok: true })
  })

  .put('/categories/:id/cover', async (c) => {
    const { photoId } = await parseJson(c, z.object({ photoId: z.uuid().nullable() }))
    const categoryId = Number(c.req.param('id'))
    if (photoId) {
      const [p] = await db.select().from(t.photos).where(eq(t.photos.id, photoId))
      if (!p || p.categoryId !== categoryId) throw new HTTPException(400, { message: 'The cover must be a photo in that category' })
    }
    const [row] = await db.update(t.photoCategories).set({ coverPhotoId: photoId }).where(eq(t.photoCategories.id, categoryId)).returning()
    if (!row) throw new HTTPException(404, { message: 'Not found' })
    return c.json({ ok: true })
  })

  .put('/profile/photos', async (c) => {
    const data = await parseJson(c, profilePhotosSchema)
    for (const id of [data.heroPhotoId, data.avatarPhotoId]) {
      if (!id) continue
      const [p] = await db.select({ active: t.photos.active }).from(t.photos).where(eq(t.photos.id, id))
      if (!p) throw new HTTPException(400, { message: 'Unknown photo' })
    }
    await db.update(t.profile).set(data).where(eq(t.profile.id, 1))
    return c.json({ ok: true })
  })

import { asc, eq } from 'drizzle-orm'
import type { Photo, PhotoCategory } from '../../shared/content.ts'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'

type PhotoRow = typeof t.photos.$inferSelect

export const photoSrc = (id: string) => ({ thumb: `/img/${id}/thumb`, md: `/img/${id}/md`, lg: `/img/${id}/lg` })

export const toPhoto = (p: PhotoRow, categorySlug: string): Photo => ({
  id: p.id,
  category: categorySlug,
  alt: p.alt,
  width: p.width,
  height: p.height,
  color: p.dominantColor,
  src: photoSrc(p.id),
})

/** Public gallery data: active photos in category then photo order, and the categories that have any. */
export async function loadGallery(heroPhotoId: string | null, avatarPhotoId: string | null) {
  const [cats, rows] = await Promise.all([
    db.select().from(t.photoCategories).orderBy(asc(t.photoCategories.sort), asc(t.photoCategories.id)),
    db.select().from(t.photos).orderBy(asc(t.photos.sort), asc(t.photos.createdAt)),
  ])
  const slugById = new Map(cats.map((c) => [c.id, c.slug]))
  const catOrder = new Map(cats.map((c, i) => [c.id, i]))
  const byId = new Map(rows.map((r) => [r.id, r]))

  const active = rows
    .filter((r) => r.active)
    .sort((a, b) => catOrder.get(a.categoryId)! - catOrder.get(b.categoryId)! || a.sort - b.sort)
  const photos = active.map((r) => toPhoto(r, slugById.get(r.categoryId)!))

  const used = new Set(active.map((r) => r.categoryId))
  const categories: PhotoCategory[] = cats
    .filter((c) => used.has(c.id))
    .map((c) => {
      const cover = c.coverPhotoId ? byId.get(c.coverPhotoId) : undefined
      return { slug: c.slug, name: c.name, cover: cover?.active ? photoSrc(cover.id).thumb : null }
    })

  const pick = (id: string | null) => {
    const r = id ? byId.get(id) : undefined
    return r ? toPhoto(r, slugById.get(r.categoryId)!) : null
  }

  return { photos, categories, heroPhoto: pick(heroPhotoId), avatarPhoto: pick(avatarPhotoId) }
}

/** Why a photo can't be deleted right now, or null. */
export async function photoInUse(id: string) {
  const profile = await db.query.profile.findFirst({ where: eq(t.profile.id, 1) })
  if (profile?.heroPhotoId === id) return "It's the hero photo. Pick another hero first."
  if (profile?.avatarPhotoId === id) return "It's the profile photo. Pick another first."
  const [cover] = await db.select({ name: t.photoCategories.name }).from(t.photoCategories).where(eq(t.photoCategories.coverPhotoId, id))
  if (cover) return `It's the cover of ${cover.name}. Pick another cover first.`
  return null
}

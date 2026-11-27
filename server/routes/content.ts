import { asc, desc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { etag } from 'hono/etag'
import { settingsSchemas, type SettingKey, type SiteContent } from '../../shared/content.ts'
import { seedContent } from '../../src/data/site.ts'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { loadGallery } from '../lib/photos.ts'

/** Drops null columns so optional fields are absent, matching the seed's shape. */
function compact<T extends Record<string, unknown>>(row: T) {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null)) as { [K in keyof T]: Exclude<T[K], null> }
}

export async function loadContent(): Promise<SiteContent> {
  const [profile, socials, packages, addOns, faq, testimonials, settingsRows, terms] = await Promise.all([
    db.query.profile.findFirst({ where: eq(t.profile.id, 1) }),
    db.select({ name: t.socials.name, url: t.socials.url }).from(t.socials).orderBy(asc(t.socials.sort), asc(t.socials.id)),
    db
      .select({
        id: t.packages.id,
        name: t.packages.name,
        price: t.packages.price,
        time: t.packages.time,
        hours: t.packages.hours,
        photos: t.packages.photos,
        pax: t.packages.pax,
        extras: t.packages.extras,
        highlight: t.packages.highlight,
      })
      .from(t.packages)
      .where(eq(t.packages.active, true))
      .orderBy(asc(t.packages.sort), asc(t.packages.id)),
    db
      .select({
        id: t.addOns.id,
        name: t.addOns.name,
        price: t.addOns.price,
        priceMax: t.addOns.priceMax,
        unit: t.addOns.unit,
        maxQty: t.addOns.maxQty,
      })
      .from(t.addOns)
      .where(eq(t.addOns.active, true))
      .orderBy(asc(t.addOns.sort), asc(t.addOns.id)),
    db.select({ q: t.faq.q, a: t.faq.a }).from(t.faq).where(eq(t.faq.active, true)).orderBy(asc(t.faq.sort), asc(t.faq.id)),
    db
      .select({ quote: t.testimonials.quote, name: t.testimonials.name, session: t.testimonials.session })
      .from(t.testimonials)
      .where(eq(t.testimonials.active, true))
      .orderBy(asc(t.testimonials.sort), asc(t.testimonials.id)),
    db.select({ key: t.settings.key, value: t.settings.value }).from(t.settings),
    db.select().from(t.termsVersions).orderBy(desc(t.termsVersions.id)).limit(1),
  ])

  if (!profile) throw new Error('The database has no profile row. Run `npm run db:seed`.')
  const gallery = await loadGallery(profile.heroPhotoId, profile.avatarPhotoId)

  const stored = new Map(settingsRows.map((r) => [r.key, r.value]))
  const setting = <K extends SettingKey>(key: K) => {
    const parsed = settingsSchemas[key].safeParse(stored.get(key))
    if (parsed.success) return parsed.data as SiteContent[K & keyof SiteContent]
    console.warn(JSON.stringify({ level: 'warn', msg: 'setting missing or invalid, using seed value', key }))
    return seedContent[key as K & keyof SiteContent]
  }

  return {
    profile: {
      brand: profile.brand,
      name: profile.name,
      role: profile.role,
      headline: profile.headline,
      location: profile.location,
      specialties: profile.specialties,
      bio: profile.bio,
      email: profile.email,
      phone: profile.phone,
    },
    socials,
    packages,
    addOns: addOns.map(compact),
    faq,
    testimonials: testimonials.map(compact),
    includedInAll: setting('includedInAll'),
    shootTypes: setting('shootTypes'),
    process: setting('process'),
    termsNote: setting('termsNote'),
    depositAmount: setting('depositAmount'),
    rescheduleNoticeHours: setting('rescheduleNoticeHours'),
    freeReschedules: setting('freeReschedules'),
    terms: terms[0] ? { version: terms[0].id, bodyMd: terms[0].bodyMd } : seedContent.terms,
    ...gallery,
  }
}

export const contentRoutes = new Hono().get('/content', etag({ weak: true }), async (c) => {
  c.header('Cache-Control', 'no-cache')
  return c.json(await loadContent())
})

import { asc, desc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import {
  adminAddOnPatchSchema,
  adminAddOnSchema,
  adminFaqPatchSchema,
  adminFaqSchema,
  adminPackagePatchSchema,
  adminPackageSchema,
  adminProfileSchema,
  adminSocialsSchema,
  adminTestimonialPatchSchema,
  adminTestimonialSchema,
  settingsSchemas,
  termsSchema,
  type AdminContent,
  type TermsHistory,
} from '../../../shared/admin.ts'
import type { SettingKey, Settings } from '../../../shared/content.ts'
import { seedContent, seedPrivateSettings } from '../../../src/data/site.ts'
import { db } from '../../db/client.ts'
import * as t from '../../db/schema.ts'
import type { AdminEnv } from '../../lib/session.ts'
import { parseJson } from '../../lib/validate.ts'
import { bookingRefsTo } from '../../lib/references.ts'
import { listRoutes } from './lists.ts'

const seedSettings: Settings = {
  includedInAll: seedContent.includedInAll,
  shootTypes: seedContent.shootTypes,
  process: seedContent.process,
  termsNote: seedContent.termsNote,
  depositAmount: seedContent.depositAmount,
  rescheduleNoticeHours: seedContent.rescheduleNoticeHours,
  freeReschedules: seedContent.freeReschedules,
  ...seedPrivateSettings,
}

export async function loadSettings(): Promise<Settings> {
  const rows = await db.select().from(t.settings)
  const stored = new Map(rows.map((r) => [r.key, r.value]))
  const out = {} as Record<SettingKey, unknown>
  for (const key of Object.keys(settingsSchemas) as SettingKey[]) {
    const parsed = settingsSchemas[key].safeParse(stored.get(key))
    out[key] = parsed.success ? parsed.data : seedSettings[key]
  }
  return out as Settings
}

const iso = (d: Date) => d.toISOString()

export const adminContentRoutes = new Hono<AdminEnv>()
  .get('/content', async (c) => {
    c.header('Cache-Control', 'no-store')
    const [profile, socials, packages, addOns, faq, testimonials, settings, terms] = await Promise.all([
      db.query.profile.findFirst({ where: eq(t.profile.id, 1) }),
      db.select().from(t.socials).orderBy(asc(t.socials.sort), asc(t.socials.id)),
      db.select().from(t.packages).orderBy(asc(t.packages.sort), asc(t.packages.id)),
      db.select().from(t.addOns).orderBy(asc(t.addOns.sort), asc(t.addOns.id)),
      db.select().from(t.faq).orderBy(asc(t.faq.sort), asc(t.faq.id)),
      db.select().from(t.testimonials).orderBy(asc(t.testimonials.sort), asc(t.testimonials.id)),
      loadSettings(),
      db.select().from(t.termsVersions).orderBy(desc(t.termsVersions.id)).limit(1),
    ])
    if (!profile) throw new HTTPException(500, { message: 'No profile row. Run the seed.' })
    const body: AdminContent = {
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
        heroPhotoId: profile.heroPhotoId,
        avatarPhotoId: profile.avatarPhotoId,
      },
      socials: socials.map(({ name, url }) => ({ name, url })),
      packages: packages.map(({ id, name, price, time, hours, photos, pax, extras, highlight, active }) => ({ id, name, price, time, hours, photos, pax, extras, highlight, active })),
      addOns: addOns.map(({ id, name, price, priceMax, unit, maxQty, active }) => ({ id, name, price, priceMax, unit, maxQty, active })),
      faq: faq.map(({ id, q, a, active }) => ({ id, q, a, active })),
      testimonials: testimonials.map(({ id, quote, name, session, clientPermission, active }) => ({ id, quote, name, session, clientPermission, active })),
      settings,
      terms: terms[0]
        ? { version: terms[0].id, bodyMd: terms[0].bodyMd, createdAt: iso(terms[0].createdAt) }
        : { version: 0, bodyMd: '', createdAt: iso(new Date(0)) },
    }
    return c.json(body)
  })

  .put('/profile', async (c) => {
    const data = await parseJson(c, adminProfileSchema)
    await db.insert(t.profile).values({ id: 1, ...data }).onConflictDoUpdate({ target: t.profile.id, set: data })
    return c.json({ ok: true })
  })

  .put('/socials', async (c) => {
    const list = await parseJson(c, adminSocialsSchema)
    await db.transaction(async (tx) => {
      await tx.delete(t.socials)
      if (list.length) await tx.insert(t.socials).values(list.map((s, i) => ({ ...s, sort: i })))
    })
    return c.json({ ok: true })
  })

  .route(
    '/packages',
    listRoutes({
      table: t.packages,
      idKind: 'slug',
      create: adminPackageSchema,
      patch: adminPackagePatchSchema,
      blockDelete: async (id) =>
        (await bookingRefsTo('package', String(id))) ? 'A booking uses this package. Hide it instead.' : null,
    }),
  )
  .route(
    '/add-ons',
    listRoutes({
      table: t.addOns,
      idKind: 'slug',
      create: adminAddOnSchema,
      patch: adminAddOnPatchSchema,
      blockDelete: async (id) =>
        (await bookingRefsTo('addOn', String(id))) ? 'A booking uses this add-on. Hide it instead.' : null,
    }),
  )
  .route('/faq', listRoutes({ table: t.faq, idKind: 'serial', create: adminFaqSchema, patch: adminFaqPatchSchema }))
  .route(
    '/testimonials',
    listRoutes({ table: t.testimonials, idKind: 'serial', create: adminTestimonialSchema, patch: adminTestimonialPatchSchema }),
  )

  .put('/settings/:key', async (c) => {
    const key = c.req.param('key')
    if (!(key in settingsSchemas)) throw new HTTPException(404, { message: 'Unknown setting' })
    const { value } = await c.req.json<{ value: unknown }>().catch(() => ({ value: undefined }))
    const parsed = settingsSchemas[key as SettingKey].safeParse(value)
    if (!parsed.success) throw new HTTPException(400, { message: parsed.error.issues[0].message })
    await db
      .insert(t.settings)
      .values({ key, value: parsed.data })
      .onConflictDoUpdate({ target: t.settings.key, set: { value: parsed.data } })
    return c.json({ ok: true })
  })

  .get('/terms', async (c) => {
    c.header('Cache-Control', 'no-store')
    const rows = await db.select().from(t.termsVersions).orderBy(desc(t.termsVersions.id))
    const versions = rows.map((r) => ({ version: r.id, createdAt: iso(r.createdAt), bodyMd: r.bodyMd }))
    const body: TermsHistory = { current: versions[0], versions }
    return c.json(body)
  })

  .post('/terms', async (c) => {
    const { bodyMd } = await parseJson(c, termsSchema)
    const [row] = await db.insert(t.termsVersions).values({ bodyMd }).returning()
    return c.json({ version: row.id, createdAt: iso(row.createdAt), bodyMd: row.bodyMd }, 201)
  })

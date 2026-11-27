// Seeds the database from src/data/site.ts. Run by hand once per environment
// (`npm run db:seed`); it never runs on deploy. Running it again gives the
// same result, but it overwrites any edits made since to the seeded rows.
import { getTableColumns, sql, type SQL } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { settingsSchemas, type SettingKey } from '../../shared/content.ts'
import { seedCategories, seedContent, seedPrivateSettings } from '../../src/data/site.ts'
import { db, sqlClient } from './client.ts'
import * as t from './schema.ts'

/** `set` clause for an upsert that takes every column (except the key and created_at) from the new row. */
function excludedAll(table: PgTable, key: string) {
  const set: Record<string, SQL> = {}
  for (const [prop, col] of Object.entries(getTableColumns(table))) {
    if (prop === key || prop === 'createdAt') continue
    set[prop] = prop === 'updatedAt' ? sql`now()` : sql.raw(`excluded."${col.name}"`)
  }
  return set
}

const c = seedContent

await db.transaction(async (tx) => {
  await tx
    .insert(t.profile)
    .values({ id: 1, ...c.profile })
    .onConflictDoUpdate({ target: t.profile.id, set: excludedAll(t.profile, 'id') })

  await tx
    .insert(t.socials)
    .values(c.socials.map((s, i) => ({ id: i + 1, ...s, sort: i })))
    .onConflictDoUpdate({ target: t.socials.id, set: excludedAll(t.socials, 'id') })

  await tx
    .insert(t.packages)
    .values(c.packages.map((p, i) => ({ ...p, active: true, sort: i })))
    .onConflictDoUpdate({ target: t.packages.id, set: excludedAll(t.packages, 'id') })

  await tx
    .insert(t.addOns)
    .values(c.addOns.map((a, i) => ({ priceMax: null, unit: null, maxQty: null, ...a, active: true, sort: i })))
    .onConflictDoUpdate({ target: t.addOns.id, set: excludedAll(t.addOns, 'id') })

  await tx
    .insert(t.faq)
    .values(c.faq.map((f, i) => ({ id: i + 1, ...f, active: true, sort: i })))
    .onConflictDoUpdate({ target: t.faq.id, set: excludedAll(t.faq, 'id') })

  if (c.testimonials.length) {
    await tx
      .insert(t.testimonials)
      .values(c.testimonials.map((q, i) => ({ id: i + 1, session: null, ...q, clientPermission: true, active: true, sort: i })))
      .onConflictDoUpdate({ target: t.testimonials.id, set: excludedAll(t.testimonials, 'id') })
  }

  const settings: Record<SettingKey, unknown> = {
    includedInAll: c.includedInAll,
    shootTypes: c.shootTypes,
    process: c.process,
    termsNote: c.termsNote,
    depositAmount: c.depositAmount,
    rescheduleNoticeHours: c.rescheduleNoticeHours,
    freeReschedules: c.freeReschedules,
    ...seedPrivateSettings,
  }
  await tx
    .insert(t.settings)
    .values(
      Object.entries(settings).map(([key, value]) => ({
        key,
        value: settingsSchemas[key as SettingKey].parse(value),
      })),
    )
    .onConflictDoUpdate({ target: t.settings.key, set: excludedAll(t.settings, 'key') })

  // Photo categories: keyed by slug; covers set in the admin are kept.
  await tx
    .insert(t.photoCategories)
    .values(seedCategories.map((cat, i) => ({ ...cat, sort: i })))
    .onConflictDoUpdate({ target: t.photoCategories.slug, set: { name: sql.raw('excluded."name"'), sort: sql.raw('excluded."sort"'), updatedAt: sql`now()` } })

  // Terms are append-only: only add version 1 if there are no terms yet.
  await tx
    .insert(t.termsVersions)
    .values({ id: c.terms.version, bodyMd: c.terms.bodyMd })
    .onConflictDoNothing({ target: t.termsVersions.id })

  // Explicit ids above don't advance the serial sequences.
  for (const table of ['socials', 'faq', 'testimonials', 'terms_versions']) {
    await tx.execute(
      sql.raw(`select setval(pg_get_serial_sequence('${table}', 'id'), coalesce((select max(id) from "${table}"), 0) + 1, false)`),
    )
  }
})

console.log('Seeded.')
await sqlClient.end()

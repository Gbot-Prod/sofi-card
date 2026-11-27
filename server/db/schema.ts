import { sql } from 'drizzle-orm'
import { boolean, check, integer, jsonb, numeric, pgTable, serial, text, timestamp, uuid } from 'drizzle-orm/pg-core'

// All money values are whole PHP. Every list has `sort` for ordering.

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}

/** Single row, id = 1. */
export const profile = pgTable(
  'profile',
  {
    id: integer('id').primaryKey().default(1),
    brand: text('brand').notNull(),
    name: text('name').notNull(),
    role: text('role').notNull(),
    headline: text('headline').notNull(),
    location: text('location').notNull(),
    specialties: text('specialties').notNull(),
    bio: text('bio').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    // Phase 3: references photos.id once that table exists.
    heroPhotoId: uuid('hero_photo_id'),
    avatarPhotoId: uuid('avatar_photo_id'),
    ...timestamps,
  },
  (t) => [check('profile_single_row', sql`${t.id} = 1`)],
)

export const socials = pgTable('socials', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  url: text('url').notNull(),
  sort: integer('sort').notNull().default(0),
  ...timestamps,
})

/** Ids are stable slugs. Never hard-delete one a booking references; set active = false. */
export const packages = pgTable('packages', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  price: integer('price').notNull(),
  time: text('time').notNull(),
  hours: numeric('hours', { precision: 4, scale: 2, mode: 'number' }).notNull(),
  photos: integer('photos').notNull(),
  pax: text('pax').notNull(),
  extras: text('extras').array().notNull().default(sql`'{}'::text[]`),
  highlight: boolean('highlight').notNull().default(false),
  active: boolean('active').notNull().default(true),
  sort: integer('sort').notNull().default(0),
  ...timestamps,
})

export const addOns = pgTable('add_ons', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  price: integer('price').notNull(),
  priceMax: integer('price_max'),
  unit: text('unit'),
  maxQty: integer('max_qty'),
  active: boolean('active').notNull().default(true),
  sort: integer('sort').notNull().default(0),
  ...timestamps,
})

export const faq = pgTable('faq', {
  id: serial('id').primaryKey(),
  q: text('q').notNull(),
  a: text('a').notNull(),
  active: boolean('active').notNull().default(true),
  sort: integer('sort').notNull().default(0),
  ...timestamps,
})

export const testimonials = pgTable('testimonials', {
  id: serial('id').primaryKey(),
  quote: text('quote').notNull(),
  name: text('name').notNull(),
  session: text('session'),
  clientPermission: boolean('client_permission').notNull().default(false),
  active: boolean('active').notNull().default(true),
  sort: integer('sort').notNull().default(0),
  ...timestamps,
})

/** Each value is validated by the zod schema for its key in shared/content.ts. */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  ...timestamps,
})

/** Append-only: an edit inserts a new version, and bookings reference the one the client agreed to. */
export const termsVersions = pgTable('terms_versions', {
  id: serial('id').primaryKey(),
  bodyMd: text('body_md').notNull(),
  ...timestamps,
})

// ── Phase 2: admin auth ────────────────────────────────────────────────

/** Magic-link tokens. Only the keyed hash is stored. */
export const loginTokens = pgTable('login_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  email: text('email').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdIp: text('created_ip'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const sessions = pgTable('sessions', {
  idHash: text('id_hash').primaryKey(),
  email: text('email').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  userAgent: text('user_agent'),
})

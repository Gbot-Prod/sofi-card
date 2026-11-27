import { sql } from 'drizzle-orm'
import { boolean, check, date, index, integer, jsonb, numeric, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { BOOKING_STATUSES } from '../../shared/policy.ts'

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

// ── Phase 3: photos ────────────────────────────────────────────────────

export const photoCategories = pgTable('photo_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  // Not a foreign key: photos references categories, and this keeps the cycle out of the schema.
  // The API refuses to delete a photo while it's a cover.
  coverPhotoId: uuid('cover_photo_id'),
  sort: integer('sort').notNull().default(0),
  ...timestamps,
})

/** Variants live in the bucket at photos/<id>/<thumb|md|lg>.webp. */
export const photos = pgTable('photos', {
  id: uuid('id').primaryKey().defaultRandom(),
  categoryId: integer('category_id')
    .notNull()
    .references(() => photoCategories.id, { onDelete: 'restrict' }),
  alt: text('alt').notNull().default(''),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  dominantColor: text('dominant_color').notNull(),
  sourceHash: text('source_hash').notNull().unique(),
  active: boolean('active').notNull().default(true),
  sort: integer('sort').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// ── Phase 4: bookings ──────────────────────────────────────────────────

export const bookingStatus = pgEnum('booking_status', BOOKING_STATUSES)
export const actor = pgEnum('actor', ['client', 'admin', 'system'])
export const rescheduleStatus = pgEnum('reschedule_status', ['pending', 'approved', 'declined'])

export type BookingAddOnSnapshot = { id: string; name: string; price: number; priceMax: number | null; unit: string | null; qty: number }

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Short code shown to clients, e.g. SPH-7K2Q. */
    ref: text('ref').notNull().unique(),
    status: bookingStatus('status').notNull().default('pending'),
    /** Manila calendar date. */
    date: date('date', { mode: 'string' }).notNull(),
    shootType: text('shoot_type').notNull(),
    location: text('location').notNull(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    notes: text('notes').notNull().default(''),
    portfolioOptOut: boolean('portfolio_opt_out').notNull().default(false),
    termsVersionId: integer('terms_version_id')
      .notNull()
      .references(() => termsVersions.id),

    // Price snapshot at request time: later price edits never change a booking.
    packageId: text('package_id').notNull(),
    packageName: text('package_name').notNull(),
    packagePrice: integer('package_price').notNull(),
    packageHours: numeric('package_hours', { precision: 4, scale: 2, mode: 'number' }).notNull(),
    packagePhotos: integer('package_photos').notNull(),
    addOns: jsonb('add_ons').$type<BookingAddOnSnapshot[]>().notNull().default([]),
    estTotalMin: integer('est_total_min').notNull(),
    estTotalMax: integer('est_total_max').notNull(),

    // Set by Sophia when accepting.
    agreedTotal: integer('agreed_total'),
    depositAmount: integer('deposit_amount'),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    depositReceivedAt: timestamp('deposit_received_at', { withTimezone: true }),
    depositMethod: text('deposit_method'),
    balancePaidAt: timestamp('balance_paid_at', { withTimezone: true }),

    rescheduleCount: integer('reschedule_count').notNull().default(0),

    cancelledBy: actor('cancelled_by'),
    cancelReason: text('cancel_reason'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    /** Sophia cancelled after the deposit: refund it in full (contract 2.4). */
    refundDue: boolean('refund_due').notNull().default(false),
    refundedAt: timestamp('refunded_at', { withTimezone: true }),

    manageTokenHash: text('manage_token_hash').notNull(),
    adminNote: text('admin_note').notNull().default(''),
    createdIp: text('created_ip'),
    ...timestamps,
  },
  (t) => [
    // One shoot per day: only one booking can hold a date.
    uniqueIndex('one_shoot_per_day').on(t.date).where(sql`${t.status} in ('accepted', 'confirmed')`),
    index('bookings_status_date').on(t.status, t.date),
  ],
)

export const rescheduleRequests = pgTable(
  'reschedule_requests',
  {
    id: serial('id').primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    fromDate: date('from_date', { mode: 'string' }).notNull(),
    toDate: date('to_date', { mode: 'string' }).notNull(),
    status: rescheduleStatus('status').notNull().default('pending'),
    requiresNewDeposit: boolean('requires_new_deposit').notNull().default(false),
    message: text('message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  // Only one pending request per booking.
  (t) => [uniqueIndex('one_pending_reschedule').on(t.bookingId).where(sql`${t.status} = 'pending'`)],
)

export const blockedDates = pgTable('blocked_dates', {
  date: date('date', { mode: 'string' }).primaryKey(),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/** Audit trail for each booking, shown in the admin. Matters for deposit disputes. */
export const bookingEvents = pgTable(
  'booking_events',
  {
    id: serial('id').primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    actor: actor('actor').notNull(),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('booking_events_booking').on(t.bookingId)],
)

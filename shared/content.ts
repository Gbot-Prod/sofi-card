// The content the public site renders. The server builds it from Postgres
// (GET /api/content); src/data/site.ts holds the same shape as the seed and
// offline fallback.
import { z } from 'zod'

export const profileSchema = z.object({
  brand: z.string().min(1),
  name: z.string().min(1),
  role: z.string(),
  /** Wrap a word in *asterisks* to show it in the accent colour. */
  headline: z.string(),
  location: z.string(),
  specialties: z.string(),
  bio: z.string(),
  email: z.email(),
  phone: z.string(),
})

export const socialSchema = z.object({
  name: z.string().min(1),
  url: z.url(),
})

export const packageSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  price: z.number().int().nonnegative(),
  time: z.string(),
  /** Hours of shooting, for the contract's "_ hour of creative direction". */
  hours: z.number().positive(),
  photos: z.number().int().nonnegative(),
  pax: z.string(),
  /** Extras beyond `includedInAll`. */
  extras: z.array(z.string()),
  /** Gets the accent border and filled button. */
  highlight: z.boolean(),
})

export const addOnSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  price: z.number().int().nonnegative(),
  /** Set when the price is a range; the booking total then shows a range too. */
  priceMax: z.number().int().nonnegative().optional(),
  /** Set for add-ons charged per item; the booking form then asks how many. */
  unit: z.string().optional(),
  maxQty: z.number().int().positive().optional(),
})

export const faqSchema = z.object({ q: z.string().min(1), a: z.string().min(1) })

export const testimonialSchema = z.object({
  quote: z.string().min(1),
  name: z.string().min(1),
  session: z.string().optional(),
})

export const processStepSchema = z.object({ title: z.string().min(1), body: z.string() })

/** One zod schema per row in the `settings` table. */
export const settingsSchemas = {
  includedInAll: z.array(z.string()),
  shootTypes: z.array(z.string()).min(1),
  process: z.array(processStepSchema),
  termsNote: z.string(),
  depositAmount: z.number().int().nonnegative(),
  depositDueHours: z.number().int().positive(),
  rescheduleNoticeHours: z.number().int().nonnegative(),
  freeReschedules: z.number().int().nonnegative(),
  paymentInstructions: z.string(),
} as const

export type SettingKey = keyof typeof settingsSchemas
export type Settings = { [K in SettingKey]: z.infer<(typeof settingsSchemas)[K]> }

export const photoSchema = z.object({
  id: z.string(),
  /** Category slug. */
  category: z.string(),
  alt: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Dominant colour, shown while the image loads. */
  color: z.string(),
  src: z.object({ thumb: z.string(), md: z.string(), lg: z.string() }),
})

export const categorySchema = z.object({
  slug: z.string(),
  name: z.string(),
  /** Thumbnail URL of the cover photo, if one is set. */
  cover: z.string().nullable(),
})

export const siteContentSchema = z.object({
  profile: profileSchema,
  socials: z.array(socialSchema),
  packages: z.array(packageSchema).min(1),
  addOns: z.array(addOnSchema),
  faq: z.array(faqSchema),
  testimonials: z.array(testimonialSchema),
  includedInAll: settingsSchemas.includedInAll,
  shootTypes: settingsSchemas.shootTypes,
  process: settingsSchemas.process,
  termsNote: settingsSchemas.termsNote,
  depositAmount: settingsSchemas.depositAmount,
  rescheduleNoticeHours: settingsSchemas.rescheduleNoticeHours,
  freeReschedules: settingsSchemas.freeReschedules,
  terms: z.object({ version: z.number().int().positive(), bodyMd: z.string() }),
  /** Active photos, in display order. */
  photos: z.array(photoSchema).default([]),
  /** Categories that have at least one active photo, in order. */
  categories: z.array(categorySchema).default([]),
  heroPhoto: photoSchema.nullable().default(null),
  avatarPhoto: photoSchema.nullable().default(null),
})

export type Photo = z.infer<typeof photoSchema>
export type PhotoCategory = z.infer<typeof categorySchema>

export type Profile = z.infer<typeof profileSchema>
export type Social = z.infer<typeof socialSchema>
export type Package = z.infer<typeof packageSchema>
export type AddOn = z.infer<typeof addOnSchema>
export type FaqItem = z.infer<typeof faqSchema>
export type Testimonial = z.infer<typeof testimonialSchema>
export type ProcessStep = z.infer<typeof processStepSchema>
export type SiteContent = z.infer<typeof siteContentSchema>

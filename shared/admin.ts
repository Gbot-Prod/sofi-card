// Shapes the admin API sends and accepts. Validated on both ends.
import { z } from 'zod'
import { addOnSchema, packageSchema, profileSchema, settingsSchemas, socialSchema, type Settings } from './content.ts'

export const BIO_MAX = 300

export const adminProfileSchema = profileSchema.extend({
  bio: z.string().trim().max(BIO_MAX, `Keep the bio under ${BIO_MAX} characters`),
  heroPhotoId: z.uuid().nullable().optional(),
  avatarPhotoId: z.uuid().nullable().optional(),
})

export const adminSocialsSchema = z.array(socialSchema).max(12)

export const adminPackageSchema = packageSchema.extend({ active: z.boolean() })
export const adminPackagePatchSchema = adminPackageSchema.omit({ id: true }).partial()

const adminAddOnBase = addOnSchema.extend({
  priceMax: z.number().int().nonnegative().nullable().optional(),
  unit: z.string().trim().nullable().optional(),
  maxQty: z.number().int().positive().nullable().optional(),
  active: z.boolean(),
})
const priceMaxOk = (a: { price?: number; priceMax?: number | null }) => a.priceMax == null || a.price == null || a.priceMax >= a.price
const priceMaxIssue = { message: 'Max price must be at least the price', path: ['priceMax'] }
export const adminAddOnSchema = adminAddOnBase.refine(priceMaxOk, priceMaxIssue)
export const adminAddOnPatchSchema = adminAddOnBase.omit({ id: true }).partial().refine(priceMaxOk, priceMaxIssue)

export const adminFaqSchema = z.object({
  q: z.string().trim().min(1, 'Add a question'),
  a: z.string().trim().min(1, 'Add an answer'),
  active: z.boolean(),
})
export const adminFaqPatchSchema = adminFaqSchema.partial()

export const adminTestimonialSchema = z.object({
  quote: z.string().trim().min(1, 'Add the quote').max(600),
  name: z.string().trim().min(1, 'Add their name'),
  session: z.string().trim().nullable().optional(),
  clientPermission: z.literal(true, 'Tick the box once the client has agreed'),
  active: z.boolean(),
})
export const adminTestimonialPatchSchema = adminTestimonialSchema.partial()

export const orderSchema = z.object({ ids: z.array(z.union([z.string(), z.number()])).min(1) })

export const termsSchema = z.object({ bodyMd: z.string().trim().min(20, 'The terms look empty') })

export { settingsSchemas }

export type AdminPackage = z.infer<typeof adminPackageSchema>
export type AdminAddOn = z.infer<typeof adminAddOnSchema>
export type AdminFaq = z.infer<typeof adminFaqSchema> & { id: number }
export type AdminTestimonial = Omit<z.infer<typeof adminTestimonialSchema>, 'clientPermission'> & { id: number; clientPermission: boolean }
export type AdminProfile = z.infer<typeof adminProfileSchema>

export type AdminContent = {
  profile: AdminProfile
  socials: z.infer<typeof socialSchema>[]
  packages: AdminPackage[]
  addOns: AdminAddOn[]
  faq: AdminFaq[]
  testimonials: AdminTestimonial[]
  settings: Settings
  terms: { version: number; bodyMd: string; createdAt: string }
}

export type TermsHistory = { current: AdminContent['terms']; versions: { version: number; createdAt: string; bodyMd: string }[] }

// ── Phase 3: gallery ───────────────────────────────────────────────────

export const photoPatchSchema = z.object({
  alt: z.string().trim().max(300).optional(),
  categoryId: z.number().int().positive().optional(),
  active: z.boolean().optional(),
})

export const categoryCreateSchema = z.object({ name: z.string().trim().min(1, 'Add a name').max(40) })

export const profilePhotosSchema = z.object({
  heroPhotoId: z.uuid().nullable().optional(),
  avatarPhotoId: z.uuid().nullable().optional(),
})

export type AdminPhoto = {
  id: string
  categoryId: number
  alt: string
  width: number
  height: number
  color: string
  active: boolean
  src: { thumb: string; md: string; lg: string }
}

export type AdminCategory = { id: number; slug: string; name: string; coverPhotoId: string | null; count: number }

export type AdminGallery = {
  storageReady: boolean
  categories: AdminCategory[]
  photos: AdminPhoto[]
  heroPhotoId: string | null
  avatarPhotoId: string | null
}

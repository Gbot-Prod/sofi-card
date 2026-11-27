import { z } from 'zod'
import type { SiteContent } from './content.ts'
import { formatRange } from './format.ts'

export const TIME_ZONE = 'Asia/Manila'

/** Today's calendar date in Manila as YYYY-MM-DD. */
export function manilaDate(now: Date = new Date()) {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** The earliest date a client can request: tomorrow in Manila. */
export function minBookingDate(now: Date = new Date()) {
  return addDays(manilaDate(now), 1)
}

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')

export function makeBookingSchema(content: Pick<SiteContent, 'packages' | 'shootTypes' | 'terms'>, now: () => Date = () => new Date()) {
  return z.object({
    packageId: z.string().refine((id) => content.packages.some((p) => p.id === id), 'Choose a package'),
    /** Add-on id → quantity (1 for flat add-ons). Unselected add-ons are left out. */
    addOns: z.record(z.string(), z.number().int().positive()),
    date: z
      .string()
      .min(1, 'Pick a date')
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')
      .refine((d) => d >= minBookingDate(now()), 'Pick a date from tomorrow onwards'),
    /** The contract's "Project Type". */
    shootType: z.string().refine((t) => content.shootTypes.includes(t), 'Pick a project type'),
    /** Contract 2.5: the client asks Sophia not to use the photos in her portfolio. */
    portfolioOptOut: z.boolean(),
    agreeTerms: z.literal(true, 'Please read and agree to the terms'),
    /** The terms version the client saw. A stale one gets a 409 so the page refetches. */
    termsVersion: z.number().int().positive(),
    name: z.string().trim().min(2, 'Enter your name'),
    email: z.email('Enter a valid email'),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[\d\s()-]{7,20}$/, 'Enter a valid phone number'),
    location: z.string().trim().min(2, 'Tell me where the shoot will be'),
    notes: z.string().trim().max(1500, 'Keep notes under 1500 characters'),
  })
}

export type BookingInput = z.infer<ReturnType<typeof makeBookingSchema>>

export function calcTotal(content: Pick<SiteContent, 'packages' | 'addOns'>, packageId: string, selected: Record<string, number>) {
  const pkg = content.packages.find((p) => p.id === packageId)
  const chosen = content.addOns
    .filter((a) => (selected[a.id] ?? 0) > 0)
    .map((a) => ({ ...a, qty: Math.min(selected[a.id], a.maxQty ?? Infinity) }))
  const min = (pkg?.price ?? 0) + chosen.reduce((s, a) => s + a.price * a.qty, 0)
  const max = (pkg?.price ?? 0) + chosen.reduce((s, a) => s + (a.priceMax ?? a.price) * a.qty, 0)
  return { pkg, chosen, min, max, label: formatRange(min, max) }
}

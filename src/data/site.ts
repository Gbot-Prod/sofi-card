// Seed content for the database, and the offline fallback the site renders
// until /api/content answers. Once the database is seeded, edit content there
// (the admin, from phase 2) rather than here.
import type { AddOn, Package, SiteContent } from '../../shared/content.ts'
import { termsV1 } from './terms.ts'

export type { AddOn, Package, SiteContent }
export { addOnLabel, formatAddOnPrice, formatAddOnTotal, formatPHP } from '../../shared/format.ts'

export const seedContent: SiteContent = {
  profile: {
    brand: 'Sophenema',
    name: 'Sophia Sargado',
    role: 'Freelance Photographer',
    headline: 'Photos that look like *you*, on a good day.',
    location: 'Taguig, Metro Manila',
    specialties: 'Portraits / Editorial / Creative Direction',
    bio: 'Girlfriend of Gilbert Dolz',
    email: 'sopiasargado@gmail.com',
    phone: '+63 961 714 3017',
  },

  socials: [
    { name: 'Facebook', url: 'https://www.facebook.com/sophiasrgd' },
    { name: 'Instagram', url: 'https://www.instagram.com/sophenema/' },
    { name: 'TikTok', url: 'https://www.tiktok.com/@sophenema' },
  ],

  packages: [
    { id: 'budget', name: 'Budget', price: 2500, time: '1 hour shoot', hours: 1, photos: 20, pax: '1 person', extras: [], highlight: false },
    { id: 'starter', name: 'Starting', price: 4500, time: '2 hour shoot', hours: 2, photos: 50, pax: '1–2 people', extras: [], highlight: false },
    { id: 'standard', name: 'Standard', price: 6500, time: '3 hour shoot', hours: 3, photos: 90, pax: '1–4 people', extras: ['BTS clips included', '1 assistant on set'], highlight: true },
  ],

  addOns: [
    { id: 'video', name: 'Concept video (1–3 min edited, separate from BTS clips)', price: 2000, priceMax: 4000 },
    { id: 'overlays', name: 'Editorial overlays / graphic design edits', price: 50, priceMax: 100, unit: 'photo', maxQty: 90 },
    { id: 'person', name: 'Additional person', price: 500, unit: 'person', maxQty: 10 },
  ],

  // TODO(Sophia): check these answers match how you actually work.
  faq: [
    { q: 'Is my date booked once I send the form?', a: 'Not yet. The form sends a request. If the date is free, I accept it and send details for the ₱500 reservation deposit. Your date is booked once the deposit is received.' },
    { q: 'Is the deposit refundable?', a: 'The ₱500 deposit is non-refundable, except if I have to cancel the shoot. Then you get it back in full.' },
    { q: 'Can I reschedule?', a: 'Yes, once, with at least 5 days’ notice, and your deposit carries over. With less notice, it counts as a cancellation. A second reschedule needs a new deposit. Use the link in your confirmation email to ask for a new date.' },
    { q: 'What if I’m running late?', a: 'Message me as soon as you can. Arriving 30 minutes to 1 hour late without notice counts as a no-show, and the deposit is forfeited.' },
    { q: 'Where do shoots happen?', a: 'Anywhere in Metro Manila. Tell me your preferred location in the form. Travel outside Metro Manila can be arranged.' },
    { q: 'How long until I get my photos?', a: 'About one week after the shoot. Your online gallery stays up for 5–6 months, so download your favorites before then.' },
    { q: 'Can I use the photos for my business?', a: 'The photos are for personal use, including your own social media with credit. Business or commercial use needs a separate licence. Ask me for a quote.' },
    { q: 'Can I add people or a video later?', a: 'Yes. Message me before the shoot and I will update your package and total.' },
  ],

  // Only real client quotes. The Testimonials section stays hidden while
  // this list is empty, so nothing made-up appears on the site.
  testimonials: [],

  /** Included in every package, so the cards only list what differs. */
  includedInAll: ['Moodboard & concept planning', 'Online gallery (5–6 months access)', '1-week turnaround'],

  /** Shoot types the packages cover (all outdoors). */
  shootTypes: ['pre-debut', 'creative', 'prenup', 'street-style', 'cosplay'],

  process: [
    { title: 'Request a date', body: 'Pick a package and a free date in the booking form. Nothing is charged yet.' },
    { title: 'I accept and send deposit details', body: 'If the date works, I hold it for you and send payment details by email.' },
    { title: 'Pay the ₱500 deposit to confirm', body: 'Your booking is confirmed once the deposit arrives. Then we plan the concept, outfits and location.' },
    { title: 'Shoot day', body: 'Relaxed direction on the day so you can focus on being yourself.' },
    { title: 'Photos within a week', body: 'Your edited gallery is delivered online, ready to download and share.' },
  ],

  termsNote: 'Full terms, payment schedule and policies are detailed in the service contract.',

  depositAmount: 500,
  rescheduleNoticeHours: 120,
  freeReschedules: 1,

  terms: { version: 1, bodyMd: termsV1 },

  // Photos live in the bucket (admin › Gallery). Until there are any, the
  // site falls back to files in src/assets/portfolio and src/assets/picture.jpg.
  photos: [],
  categories: [],
  heroPhoto: null,
  avatarPhoto: null,
}

/** Gallery categories created by the seed (the admin can add more). */
export const seedCategories = [
  { slug: 'pre-debut', name: 'Pre-debut' },
  { slug: 'creative', name: 'Creative' },
  { slug: 'prenup', name: 'Prenup' },
  { slug: 'street-style', name: 'Street style' },
  { slug: 'cosplay', name: 'Cosplay' },
]

/** Settings stored in the database but not sent to the public site. */
export const seedPrivateSettings = {
  depositDueHours: 72,
  paymentInstructions: '',
}

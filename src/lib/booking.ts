// Browser-only booking helpers. The schema and pricing live in shared/booking.ts.
import { calcTotal, type BookingInput } from '../../shared/booking.ts'
import type { SiteContent } from '../../shared/content.ts'
import { addOnLabel, formatPHP } from '../../shared/format.ts'

export function formatDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
}

const ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_KEY as string | undefined

// Phase 4 replaces this with POST /api/bookings.
export async function sendBooking(content: SiteContent, data: BookingInput) {
  if (!ACCESS_KEY) {
    throw new Error('The booking form is not set up yet. Please message me directly instead.')
  }
  const { pkg, chosen, label } = calcTotal(content, data.packageId, data.addOns)

  const res = await fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      access_key: ACCESS_KEY,
      subject: `Booking request: ${pkg?.name} on ${formatDate(data.date)}`,
      from_name: 'Sophenema booking form',
      replyto: data.email,
      Name: data.name,
      Email: data.email,
      Phone: data.phone,
      Package: `${pkg?.name} (${formatPHP(pkg?.price ?? 0)})`,
      'Add-ons': chosen.length ? chosen.map((a) => addOnLabel(a, a.qty)).join(', ') : 'None',
      Date: formatDate(data.date),
      Location: data.location,
      Notes: data.notes || '—',
      'Estimated total': label,
    }),
  })

  const json = (await res.json().catch(() => null)) as { success?: boolean; message?: string } | null
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || 'Something went wrong sending your request. Please try again.')
  }
}

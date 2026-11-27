// Browser-side booking calls. The schema and pricing live in shared/booking.ts.
import type { ManageView } from '../../shared/bookings.ts'

export function formatDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
}

export class BookingError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new BookingError(0, "Couldn't reach the server. Check your connection and try again.")
  }
  const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null
  if (!res.ok) {
    const message = res.status === 429 ? 'Too many tries. Please wait a bit and try again.' : (data?.error ?? 'Something went wrong. Please try again.')
    throw new BookingError(res.status, message, data?.code)
  }
  return data as T
}

export const sendBooking = (data: Record<string, unknown>) => call<{ ref: string }>('POST', '/bookings', data)

export const getBooking = (ref: string, t: string) => call<ManageView>('GET', `/bookings/${encodeURIComponent(ref)}?t=${encodeURIComponent(t)}`)

export const cancelBooking = (ref: string, t: string, opts: { reason?: string; confirmForfeit?: boolean }) =>
  call<ManageView>('POST', `/bookings/${encodeURIComponent(ref)}/cancel`, { t, ...opts })

export const requestReschedule = (ref: string, t: string, toDate: string, acknowledgeNewDeposit: boolean) =>
  call<ManageView>('POST', `/bookings/${encodeURIComponent(ref)}/reschedule`, { t, toDate, acknowledgeNewDeposit })

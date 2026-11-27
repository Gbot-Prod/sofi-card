// Contract rules (clauses 2.1, 2.4) as pure functions, shared by the server,
// the manage page and the admin.

export const BOOKING_STATUSES = ['pending', 'accepted', 'confirmed', 'completed', 'no_show', 'declined', 'cancelled'] as const
export type BookingStatus = (typeof BOOKING_STATUSES)[number]

/** Statuses that hold the date (one shoot per day). */
export const HOLDS_DATE: readonly BookingStatus[] = ['accepted', 'confirmed']

export const MANILA_OFFSET_HOURS = 8 // Asia/Manila has no daylight saving.

/** The shoot date's start (00:00 Manila) as a Date. There are no time slots, so the day start is the reference point. */
export function shootStart(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, -MANILA_OFFSET_HOURS))
}

export function hoursUntilShoot(date: string, now: Date = new Date()) {
  return (shootStart(date).getTime() - now.getTime()) / 3_600_000
}

export type PolicySettings = { rescheduleNoticeHours: number; freeReschedules: number; depositAmount: number }

export type CancelCheck =
  | { allowed: true; forfeitsDeposit: boolean; warning?: string }
  | { allowed: false; reason: string }

/** Clients can cancel until the booking is closed. After the deposit, it's forfeited (2.4). */
export function canClientCancel(status: BookingStatus, s: Pick<PolicySettings, 'depositAmount'>): CancelCheck {
  if (status === 'pending' || status === 'accepted') return { allowed: true, forfeitsDeposit: false }
  if (status === 'confirmed')
    return {
      allowed: true,
      forfeitsDeposit: true,
      warning: `Your ₱${s.depositAmount.toLocaleString('en-PH')} deposit is non-refundable (contract 2.4). Cancelling now means it is forfeited.`,
    }
  return { allowed: false, reason: 'This booking is already closed.' }
}

export type RescheduleInput = {
  status: BookingStatus
  date: string
  rescheduleCount: number
  hasPendingRequest: boolean
}

export type RescheduleCheck =
  | { allowed: true; requiresNewDeposit: boolean; warning?: string }
  | { allowed: false; reason: string }

/** Contract 2.4: one free reschedule with at least `rescheduleNoticeHours` notice; later ones need a new deposit. */
export function canRequestReschedule(b: RescheduleInput, s: PolicySettings, now: Date = new Date()): RescheduleCheck {
  if (b.status === 'pending' || b.status === 'accepted')
    return { allowed: false, reason: "Your booking isn't confirmed yet. To change the date, cancel this request and send a new one, or message Sophia." }
  if (b.status !== 'confirmed') return { allowed: false, reason: 'This booking is closed.' }
  if (b.hasPendingRequest) return { allowed: false, reason: 'You already have a reschedule request waiting for Sophia.' }
  if (hoursUntilShoot(b.date, now) < s.rescheduleNoticeHours) {
    const days = Math.round(s.rescheduleNoticeHours / 24)
    return {
      allowed: false,
      reason: `Less than ${days} days before the shoot, a reschedule counts as a cancellation and the deposit is forfeited. Please message Sophia.`,
    }
  }
  if (b.rescheduleCount >= s.freeReschedules)
    return {
      allowed: true,
      requiresNewDeposit: true,
      warning: `You've used your free reschedule, so the new date needs a new ₱${s.depositAmount.toLocaleString('en-PH')} deposit (contract 2.4).`,
    }
  return { allowed: true, requiresNewDeposit: false }
}

/** Accepted bookings whose deposit hasn't arrived within `depositDueHours`. */
export function isDepositOverdue(status: BookingStatus, acceptedAt: Date | null, depositDueHours: number, now: Date = new Date()) {
  return status === 'accepted' && acceptedAt !== null && now.getTime() - acceptedAt.getTime() > depositDueHours * 3_600_000
}

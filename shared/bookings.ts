// What the booking API returns to the manage page and the admin.
import type { BookingStatus } from './policy.ts'

export type BookingAddOn = { id: string; name: string; price: number; priceMax: number | null; unit: string | null; qty: number }

/** GET /api/bookings/:ref?t= (the client's private manage page). */
export type ManageView = {
  ref: string
  status: BookingStatus
  date: string
  shootType: string
  location: string
  packageName: string
  addOns: BookingAddOn[]
  estTotalMin: number
  estTotalMax: number
  agreedTotal: number | null
  depositAmount: number | null
  depositReceived: boolean
  /** Only once the deposit is received. */
  balance: number | null
  pendingReschedule: { toDate: string; requiresNewDeposit: boolean } | null
  actions: {
    cancel: { allowed: true; forfeitsDeposit: boolean; warning?: string } | { allowed: false; reason: string }
    reschedule: { allowed: true; requiresNewDeposit: boolean; warning?: string } | { allowed: false; reason: string }
  }
  rescheduleNoticeHours: number
  contact: { email: string; phone: string }
}

export type AdminBookingRow = {
  id: string
  ref: string
  status: BookingStatus
  date: string
  name: string
  shootType: string
  packageName: string
  estTotalMin: number
  estTotalMax: number
  agreedTotal: number | null
  depositOverdue: boolean
  refundDue: boolean
  refunded: boolean
  pendingReschedules: number
  createdAt: string
}

export type BookingEvent = { id: number; type: string; actor: 'client' | 'admin' | 'system'; data: Record<string, unknown>; createdAt: string }

export type RescheduleRequest = {
  id: number
  fromDate: string
  toDate: string
  status: 'pending' | 'approved' | 'declined'
  requiresNewDeposit: boolean
  createdAt: string
  decidedAt: string | null
}

export type AdminBookingDetail = AdminBookingRow & {
  email: string
  phone: string
  location: string
  notes: string
  portfolioOptOut: boolean
  termsVersion: number
  packageId: string
  packagePrice: number
  packageHours: number
  packagePhotos: number
  addOns: BookingAddOn[]
  depositAmount: number | null
  acceptedAt: string | null
  depositReceivedAt: string | null
  depositMethod: string | null
  balancePaidAt: string | null
  balance: number | null
  rescheduleCount: number
  cancelledBy: 'client' | 'admin' | 'system' | null
  cancelReason: string | null
  cancelledAt: string | null
  refundedAt: string | null
  adminNote: string
  events: BookingEvent[]
  reschedules: RescheduleRequest[]
  /** Other pending requests for the same date (to decline once one is accepted). */
  sameDatePending: { id: string; ref: string; name: string }[]
}

export type CalendarDay = { date: string; held?: { id: string; ref: string; status: BookingStatus; name: string }; blocked?: string | null; pending: number }

export type ContractData = {
  ref: string
  clientName: string
  shootType: string
  location: string
  date: string
  agreedTotal: number | null
  depositAmount: number | null
  balance: number | null
  packageName: string
  packageHours: number
  packagePhotos: number
  addOns: BookingAddOn[]
  includedInAll: string[]
  terms: { version: number; bodyMd: string }
  photographer: string
}

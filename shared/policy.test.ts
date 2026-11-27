import { describe, expect, it } from 'vitest'
import { canClientCancel, canRequestReschedule, hoursUntilShoot, isDepositOverdue, shootStart } from './policy.ts'

const s = { rescheduleNoticeHours: 120, freeReschedules: 1, depositAmount: 500 }
const confirmed = { status: 'confirmed' as const, date: '2026-03-20', rescheduleCount: 0, hasPendingRequest: false }

describe('hoursUntilShoot', () => {
  it('counts from 00:00 Manila on the shoot date', () => {
    expect(shootStart('2026-03-20').toISOString()).toBe('2026-03-19T16:00:00.000Z')
    expect(hoursUntilShoot('2026-03-20', new Date('2026-03-19T15:00:00Z'))).toBe(1)
  })

  it('crosses the Manila midnight boundary correctly', () => {
    // 23:59 Manila on the 19th is one minute before the shoot day starts.
    expect(hoursUntilShoot('2026-03-20', new Date('2026-03-19T15:59:00Z'))).toBeCloseTo(1 / 60)
    expect(hoursUntilShoot('2026-03-20', new Date('2026-03-19T16:00:00Z'))).toBe(0)
  })
})

describe('canRequestReschedule (contract 2.4)', () => {
  // The shoot starts 2026-03-19T16:00Z; 120 h before is 2026-03-14T16:00Z.
  it('allows exactly 120 hours before', () => {
    const r = canRequestReschedule(confirmed, s, new Date('2026-03-14T16:00:00Z'))
    expect(r).toEqual({ allowed: true, requiresNewDeposit: false })
  })

  it('refuses at 119 hours with the forfeit wording', () => {
    const r = canRequestReschedule(confirmed, s, new Date('2026-03-14T17:00:00Z'))
    expect(r.allowed).toBe(false)
    expect(!r.allowed && r.reason).toMatch(/counts as a cancellation and the deposit is forfeited/)
  })

  it('flags the second reschedule as needing a new deposit', () => {
    const r = canRequestReschedule({ ...confirmed, rescheduleCount: 1 }, s, new Date('2026-03-01T00:00:00Z'))
    expect(r).toMatchObject({ allowed: true, requiresNewDeposit: true })
  })

  it('only applies to confirmed bookings without a pending request', () => {
    const early = new Date('2026-03-01T00:00:00Z')
    expect(canRequestReschedule({ ...confirmed, status: 'accepted' }, s, early).allowed).toBe(false)
    expect(canRequestReschedule({ ...confirmed, status: 'cancelled' }, s, early).allowed).toBe(false)
    expect(canRequestReschedule({ ...confirmed, hasPendingRequest: true }, s, early).allowed).toBe(false)
  })
})

describe('canClientCancel', () => {
  it('is free before the deposit and forfeits it after', () => {
    expect(canClientCancel('pending', s)).toEqual({ allowed: true, forfeitsDeposit: false })
    expect(canClientCancel('accepted', s)).toEqual({ allowed: true, forfeitsDeposit: false })
    expect(canClientCancel('confirmed', s)).toMatchObject({ allowed: true, forfeitsDeposit: true })
    expect(canClientCancel('completed', s).allowed).toBe(false)
  })
})

describe('isDepositOverdue', () => {
  const accepted = new Date('2026-03-01T00:00:00Z')
  it('flags accepted bookings after depositDueHours', () => {
    expect(isDepositOverdue('accepted', accepted, 72, new Date('2026-03-03T23:00:00Z'))).toBe(false)
    expect(isDepositOverdue('accepted', accepted, 72, new Date('2026-03-04T01:00:00Z'))).toBe(true)
    expect(isDepositOverdue('confirmed', accepted, 72, new Date('2026-03-10T00:00:00Z'))).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { seedContent } from '../src/data/site.ts'
import { addDays, calcTotal, makeBookingSchema, manilaDate, minBookingDate } from './booking.ts'

describe('minBookingDate (Asia/Manila)', () => {
  it('is tomorrow in Manila just before Manila midnight', () => {
    // 2026-03-10 23:59 in Manila (UTC+8) is 15:59 UTC.
    const now = new Date('2026-03-10T15:59:00Z')
    expect(manilaDate(now)).toBe('2026-03-10')
    expect(minBookingDate(now)).toBe('2026-03-11')
  })

  it('rolls over at Manila midnight, not UTC midnight', () => {
    // 2026-03-11 00:00 in Manila is still 2026-03-10 in UTC.
    const now = new Date('2026-03-10T16:00:00Z')
    expect(manilaDate(now)).toBe('2026-03-11')
    expect(minBookingDate(now)).toBe('2026-03-12')
  })

  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })
})

describe('calcTotal', () => {
  it('prices a package alone', () => {
    const t = calcTotal(seedContent, 'standard', {})
    expect([t.min, t.max, t.label]).toEqual([6500, 6500, 'PHP 6,500'])
  })

  it('adds flat, ranged and per-unit add-ons', () => {
    const t = calcTotal(seedContent, 'starter', { video: 1, overlays: 10, person: 2 })
    expect(t.min).toBe(4500 + 2000 + 500 + 1000)
    expect(t.max).toBe(4500 + 4000 + 1000 + 1000)
    expect(t.label).toBe('PHP 8,000–10,500')
  })

  it('caps quantities at maxQty and ignores unknown add-ons', () => {
    const t = calcTotal(seedContent, 'budget', { person: 99, nope: 3 })
    expect(t.min).toBe(2500 + 500 * 10)
    expect(t.chosen.map((a) => a.id)).toEqual(['person'])
  })
})

describe('makeBookingSchema', () => {
  const now = () => new Date('2026-03-10T04:00:00Z')
  const schema = makeBookingSchema(seedContent, now)
  const valid = {
    packageId: 'starter',
    addOns: {},
    date: '2026-03-11',
    name: 'Ana Cruz',
    email: 'ana@example.com',
    phone: '+63 917 123 4567',
    location: 'BGC, Taguig',
    notes: '',
    shootType: 'creative',
    portfolioOptOut: false,
    agreeTerms: true,
    termsVersion: 1,
  }

  it('accepts a valid request', () => {
    expect(schema.safeParse(valid).success).toBe(true)
  })

  it('rejects unknown packages and past dates', () => {
    expect(schema.safeParse({ ...valid, packageId: 'deluxe' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, date: '2026-03-10' }).success).toBe(false)
  })

  it('needs the terms agreed and a known project type', () => {
    expect(schema.safeParse({ ...valid, agreeTerms: false }).success).toBe(false)
    expect(schema.safeParse({ ...valid, shootType: 'wedding' }).success).toBe(false)
  })

  it('has no time field', () => {
    expect(Object.keys(schema.shape)).not.toContain('time')
  })
})

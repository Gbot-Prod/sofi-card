import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'

// In-memory sliding window. Fine for one Railway replica; resets on deploy.
const hits = new Map<string, number[]>()

/** Returns false (and records nothing) once `key` has `limit` hits inside `windowMs`. */
export function allow(key: string, limit: number, windowMs: number, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= limit) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)
  return true
}

/** Throws 429 when over the limit. */
export function limitOrThrow(key: string, limit: number, windowMs: number) {
  if (!allow(key, limit, windowMs)) throw new HTTPException(429, { message: 'Too many requests. Please try again later.' })
}

/** The client IP: the first x-forwarded-for entry (Railway's proxy sets it). */
export function clientIp(c: Context) {
  return c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
}

// Drop stale keys now and then so the map can't grow forever.
setInterval(() => {
  const now = Date.now()
  for (const [k, ts] of hits) if (!ts.some((t) => now - t < 24 * 3600_000)) hits.delete(k)
}, 3600_000).unref()

export const _resetRateLimits = () => hits.clear()

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { env } from '../env.ts'

/** A random 32-byte token, URL-safe. Only its hash is ever stored. */
export const randomToken = () => randomBytes(32).toString('base64url')

/** Keyed SHA-256 of a token, hex. A database leak alone can't be replayed. */
export const hashToken = (token: string) => createHmac('sha256', env.SESSION_SECRET).update(token).digest('hex')

export function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, 'hex')
  const bb = Buffer.from(b, 'hex')
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

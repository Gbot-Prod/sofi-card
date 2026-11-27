import { and, eq, gt, lt } from 'drizzle-orm'
import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { env, isProd } from '../env.ts'
import { hashToken, randomToken } from './tokens.ts'

const COOKIE = 'sid'
const SESSION_MS = 30 * 24 * 3600_000

export type AdminEnv = { Variables: { adminEmail: string } }

function writeCookie(c: Context, value: string) {
  setCookie(c, COOKIE, value, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_MS / 1000,
  })
}

export async function createSession(c: Context, email: string) {
  const id = randomToken()
  await db.insert(t.sessions).values({
    idHash: hashToken(id),
    email,
    expiresAt: new Date(Date.now() + SESSION_MS),
    userAgent: c.req.header('user-agent')?.slice(0, 300),
  })
  writeCookie(c, id)
}

/** The signed-in admin's email, or null. Extends the session once it's past half its life. */
export async function currentAdmin(c: Context) {
  const id = getCookie(c, COOKIE)
  if (!id) return null
  const idHash = hashToken(id)
  const [s] = await db
    .select()
    .from(t.sessions)
    .where(and(eq(t.sessions.idHash, idHash), gt(t.sessions.expiresAt, new Date())))
  if (!s || s.email !== env.ADMIN_EMAIL) return null
  if (s.expiresAt.getTime() - Date.now() < SESSION_MS / 2) {
    await db.update(t.sessions).set({ expiresAt: new Date(Date.now() + SESSION_MS) }).where(eq(t.sessions.idHash, idHash))
    writeCookie(c, id)
  }
  return s.email
}

export async function destroySession(c: Context) {
  const id = getCookie(c, COOKIE)
  if (id) await db.delete(t.sessions).where(eq(t.sessions.idHash, hashToken(id)))
  deleteCookie(c, COOKIE, { path: '/' })
}

/**
 * Guards /api/admin/*: needs a valid session cookie, and mutating requests must
 * be JSON or multipart with an Origin matching PUBLIC_URL (CSRF defence on top
 * of SameSite=Lax).
 */
export const requireAdmin: MiddlewareHandler<AdminEnv> = async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin')
    if (origin !== env.PUBLIC_URL) return c.json({ error: 'Bad origin' }, 403)
    const type = c.req.header('content-type') ?? ''
    if (c.req.method !== 'DELETE' && !type.startsWith('application/json') && !type.startsWith('multipart/form-data'))
      return c.json({ error: 'Unsupported content type' }, 415)
  }
  const email = await currentAdmin(c)
  if (!email) return c.json({ error: 'Not signed in' }, 401)
  c.set('adminEmail', email)
  await next()
}

/** Deletes expired sessions and login tokens. Runs daily. */
export async function pruneAuth() {
  const now = new Date()
  await db.delete(t.sessions).where(lt(t.sessions.expiresAt, now))
  await db.delete(t.loginTokens).where(lt(t.loginTokens.expiresAt, new Date(now.getTime() - 24 * 3600_000)))
}

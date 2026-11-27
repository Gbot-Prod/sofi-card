import { and, eq, gt, isNull } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { env } from '../env.ts'
import { sendEmail } from '../lib/email/index.ts'
import { loginEmail } from '../lib/email/templates/login.ts'
import { allow, clientIp, limitOrThrow } from '../lib/rateLimit.ts'
import { createSession, currentAdmin, destroySession } from '../lib/session.ts'
import { hashToken, randomToken } from '../lib/tokens.ts'
import { parseJson } from '../lib/validate.ts'

const WINDOW = 15 * 60_000
const SENT_MESSAGE = "If that's the admin email, a sign-in link is on its way."

export const authRoutes = new Hono()
  .post('/auth/request', async (c) => {
    const ip = clientIp(c)
    limitOrThrow(`login-ip:${ip}`, 5, WINDOW)
    const { email } = await parseJson(c, z.object({ email: z.string().trim().toLowerCase().max(320) }))

    // Same answer whether or not it's the admin, so the address can't be probed.
    if (email === env.ADMIN_EMAIL && allow(`login-email:${email}`, 3, WINDOW)) {
      const token = randomToken()
      await db.insert(t.loginTokens).values({
        tokenHash: hashToken(token),
        email,
        expiresAt: new Date(Date.now() + WINDOW),
        createdIp: ip,
      })
      try {
        await sendEmail({ to: email, ...loginEmail(`${env.PUBLIC_URL}/admin/verify?token=${encodeURIComponent(token)}`) })
      } catch (e) {
        console.error(JSON.stringify({ level: 'error', msg: 'login email failed', err: String(e) }))
      }
    }
    return c.json({ message: SENT_MESSAGE })
  })

  // A POST, not a GET on the emailed link, so email scanners can't use up the token.
  .post('/auth/verify', async (c) => {
    limitOrThrow(`verify-ip:${clientIp(c)}`, 20, WINDOW)
    const { token } = await parseJson(c, z.object({ token: z.string().min(10).max(200) }))
    const [row] = await db
      .update(t.loginTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(t.loginTokens.tokenHash, hashToken(token)), isNull(t.loginTokens.usedAt), gt(t.loginTokens.expiresAt, new Date())))
      .returning()
    if (!row || row.email !== env.ADMIN_EMAIL) return c.json({ error: 'This link has expired or was already used.' }, 400)
    await createSession(c, row.email)
    return c.json({ email: row.email })
  })

  .post('/auth/logout', async (c) => {
    await destroySession(c)
    return c.json({ ok: true })
  })

  .get('/auth/me', async (c) => {
    c.header('Cache-Control', 'no-store')
    const email = await currentAdmin(c)
    return email ? c.json({ email }) : c.json({ error: 'Not signed in' }, 401)
  })

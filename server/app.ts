import { readFile } from 'node:fs/promises'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { isProd } from './env.ts'
import { requireAdmin, type AdminEnv } from './lib/session.ts'
import { adminContentRoutes } from './routes/admin/content.ts'
import { adminBookingRoutes } from './routes/admin/bookings.ts'
import { adminPhotoRoutes } from './routes/admin/photos.ts'
import { bookingRoutes } from './routes/bookings.ts'
import { imgRoutes } from './routes/img.ts'
import { authRoutes } from './routes/auth.ts'
import { contentRoutes } from './routes/content.ts'
import { healthRoutes } from './routes/health.ts'

const DIST = './dist'

export const app = new Hono()

// One JSON log line per request. No query strings: they can hold manage tokens.
app.use(async (c, next) => {
  const start = performance.now()
  await next()
  console.log(
    JSON.stringify({
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - start),
    }),
  )
})

app.use(
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      objectSrc: ["'none'"],
    },
    // Keeps manage-link tokens out of Referer headers.
    referrerPolicy: 'same-origin',
    crossOriginEmbedderPolicy: false,
  }),
)

const tooLarge = bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ error: 'Request too large' }, 413) })
const uploadLimit = bodyLimit({ maxSize: 26 * 1024 * 1024, onError: (c) => c.json({ error: 'Photos must be under 25 MB.' }, 413) })

const api = new Hono()
// 1 MB for JSON; photo uploads get 25 MB (plus multipart overhead).
api.use((c, next) => (c.req.method === 'POST' && c.req.path === '/api/admin/photos' ? uploadLimit(c, next) : tooLarge(c, next)))
api.route('/', healthRoutes)
api.route('/', contentRoutes)
api.route('/', authRoutes)
api.route('/', bookingRoutes)

const admin = new Hono<AdminEnv>()
admin.use(requireAdmin)
admin.route('/', adminContentRoutes)
admin.route('/', adminPhotoRoutes)
admin.route('/', adminBookingRoutes)
api.route('/admin', admin)

api.all('*', (c) => c.json({ error: 'Not found' }, 404))
app.route('/api', api)
app.route('/img', imgRoutes)

// Vite build output. Hashed files never change, so browsers can keep them for a year.
app.use(
  '*',
  serveStatic({
    root: DIST,
    onFound: (path, c) => {
      const hashed = path.replace(/\\/g, '/').includes('/assets/')
      c.header('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache')
    },
  }),
)

// SPA fallback: any other GET gets index.html and the client router takes over.
let indexHtml: string | undefined
app.get('*', async (c) => {
  indexHtml ??= await readFile(`${DIST}/index.html`, 'utf8').catch(() => undefined)
  if (!indexHtml) return c.text('dist/index.html not found. Run `npm run build`, or use the Vite dev server.', 404)
  c.header('Cache-Control', 'no-cache')
  return c.html(indexHtml)
})

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status)
  console.error(JSON.stringify({ level: 'error', path: c.req.path, msg: err.message, stack: isProd ? undefined : err.stack }))
  return c.json({ error: 'Something went wrong' }, 500)
})

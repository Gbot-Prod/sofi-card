import { readFile } from 'node:fs/promises'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { isProd } from './env.ts'
import { contentRoutes } from './routes/content.ts'
import { healthRoutes } from './routes/health.ts'

const DIST = './dist'

export const app = new Hono()

// One JSON log line per request.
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

const api = new Hono()
api.route('/', healthRoutes)
api.route('/', contentRoutes)
api.all('*', (c) => c.json({ error: 'Not found' }, 404))
app.route('/api', api)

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

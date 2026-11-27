import { serve } from '@hono/node-server'
import { app } from './app.ts'
import { sqlClient } from './db/client.ts'
import { env } from './env.ts'
import { pruneAuth } from './lib/session.ts'

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(JSON.stringify({ msg: 'listening', port: info.port, env: env.NODE_ENV, email: env.EMAIL_PROVIDER }))
})

// Daily housekeeping: drop expired sessions and login tokens.
const prune = () => pruneAuth().catch((e) => console.error(JSON.stringify({ level: 'error', msg: 'prune failed', err: String(e) })))
setTimeout(prune, 60_000).unref()
setInterval(prune, 24 * 3600_000).unref()

// Railway sends SIGTERM on redeploy; finish in-flight requests, then close the pool.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(async () => {
      await sqlClient.end({ timeout: 5 })
      process.exit(0)
    })
  })
}

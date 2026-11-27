import { serve } from '@hono/node-server'
import { app } from './app.ts'
import { sqlClient } from './db/client.ts'
import { env } from './env.ts'

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(JSON.stringify({ msg: 'listening', port: info.port, env: env.NODE_ENV }))
})

// Railway sends SIGTERM on redeploy; finish in-flight requests, then close the pool.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(async () => {
      await sqlClient.end({ timeout: 5 })
      process.exit(0)
    })
  })
}

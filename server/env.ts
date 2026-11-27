import { z } from 'zod'

// Load .env in development. Railway sets real environment variables.
if (process.env.NODE_ENV !== 'production') {
  try {
    process.loadEnvFile()
  } catch {
    // No .env file; rely on the environment.
  }
}

const isProduction = process.env.NODE_ENV === 'production'
/** Required in production; a dev default otherwise. */
const prodRequired = <T extends z.ZodType>(schema: T, devDefault: z.infer<T>) =>
  isProduction ? schema : schema.default(devDefault as never)

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.url(),

    /** Base URL for links in emails, and the allowed Origin for admin requests. No trailing slash. */
    PUBLIC_URL: prodRequired(z.url().transform((u) => u.replace(/\/+$/, '')), 'http://localhost:5173'),
    /** The only address that can sign in to the admin. */
    ADMIN_EMAIL: prodRequired(z.email().transform((e) => e.toLowerCase()), 'admin@example.com'),
    /** Key for hashing login, session and manage-link tokens. */
    SESSION_SECRET: prodRequired(z.string().min(32), 'dev-only-session-secret-change-me-0123456789'),

    EMAIL_PROVIDER: z.enum(['console', 'gmail', 'resend']).default('console'),
    EMAIL_FROM: z.string().default('Sophenema <no-reply@localhost>'),
    GMAIL_USER: z.string().optional(),
    GMAIL_APP_PASSWORD: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),

    // Phase 3: Railway bucket (S3 API).
    S3_ENDPOINT: z.url().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_REGION: z.string().default('auto'),
    /** Path-style URLs (endpoint/bucket/key). Needed for S3Mock/MinIO locally. */
    S3_FORCE_PATH_STYLE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
  })
  .superRefine((e, ctx) => {
    if (e.EMAIL_PROVIDER === 'gmail' && !(e.GMAIL_USER && e.GMAIL_APP_PASSWORD))
      ctx.addIssue({ code: 'custom', message: 'EMAIL_PROVIDER=gmail needs GMAIL_USER and GMAIL_APP_PASSWORD' })
    if (e.EMAIL_PROVIDER === 'resend' && !e.RESEND_API_KEY)
      ctx.addIssue({ code: 'custom', message: 'EMAIL_PROVIDER=resend needs RESEND_API_KEY' })
  })

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  console.error('Invalid environment variables:\n' + z.prettifyError(parsed.error))
  process.exit(1)
}

export const env = parsed.data
export const isProd = env.NODE_ENV === 'production'

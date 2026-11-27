# Sophenema

Portfolio and booking site for Sophia Sargado, photographer in Taguig. One Node service on Railway serves the React site, the admin at `/admin` and a JSON API, backed by Postgres and a Railway bucket for photos.

- **Frontend:** React 19, Vite, Tailwind v4 (`src/`)
- **Server:** Hono, Drizzle, Postgres (`server/`)
- **Shared:** zod schemas, pricing and contract rules used on both sides (`shared/`)

## Editing content

Sophia edits everything in the admin at `/admin` (sign-in is a magic link to `ADMIN_EMAIL`): profile, packages, add-ons, FAQ, reviews, the process steps, booking settings (deposit, notice period, payment instructions), the contract terms, and gallery photos.

`src/data/site.ts` is the seed for a new database and the fallback the site renders if the API is down.

| What | Where |
| --- | --- |
| Page title and link-preview text | `index.html` |
| Link-preview image | `public/og-image.jpg` (1200×630 works best) |

## Bookings

Clients pick a date (one shoot per day) and send a request. It follows the contract:

1. **Request**: saved with the terms version the client agreed to. Both sides get an email; the client's has a private manage link.
2. **Accepted**: Sophia sets the agreed total; the date is held and the client is emailed payment instructions for the ₱500 deposit.
3. **Confirmed**: Sophia marks the deposit received (GCash, Maya, bank). There's no payment processing on the site.
4. **Completed** or **no-show**.

From the manage link, clients can cancel (the deposit is forfeited once paid) or ask for one free reschedule with at least 5 days' notice. If Sophia cancels after the deposit, the booking is flagged "refund owed" until she marks it refunded. Each booking has a printable, pre-filled contract.

## Development

```sh
npm install
docker run -d --name sofi-pg -e POSTGRES_PASSWORD=dev -p 5433:5432 postgres:17
cp .env.example .env          # then fill in DATABASE_URL etc.
npm run db:migrate && npm run db:seed
npm run dev                   # Vite on :5173 + API on :3000
npm test                      # unit + route tests (route tests need the DB)
npm run lint
```

`EMAIL_PROVIDER=console` (the default) prints emails, including sign-in links, to the terminal. For photo uploads locally, see the S3Mock lines in `.env.example`.

| Script | Does |
| --- | --- |
| `npm run build` | Type-checks, builds the site into `dist/` and the server into `server-dist/` |
| `npm start` | Runs the built server |
| `npm run db:generate` | Creates a migration from `server/db/schema.ts` changes (commit it) |
| `npm run db:migrate` | Applies migrations (runs automatically before each Railway deploy) |
| `npm run db:seed` | Seeds a new database from `src/data/site.ts` (once per environment; overwrites edits) |
| `npm run photos:import` | Imports `src/assets/portfolio/<category>/*` into the gallery |

## Deploying (Railway)

Service `web`: build `npm run build`, pre-deploy `npm run db:migrate`, start `npm start`, health check `/api/health`. Variables are listed in `.env.example`; on Railway `DATABASE_URL` and the `S3_*` values reference the Postgres service and the `photos` bucket.

Emails go through Gmail SMTP until there's a domain: set `EMAIL_PROVIDER=gmail`, `GMAIL_USER` and `GMAIL_APP_PASSWORD` (needs 2-step verification). With a domain verified in Resend, switch to `EMAIL_PROVIDER=resend` and update `PUBLIC_URL`.

After a domain is set up, change `og:image` in `index.html` to the full URL so link previews show the image.

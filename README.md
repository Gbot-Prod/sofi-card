# Sophenema

Portfolio and booking site for Sophia Sargado. React + Vite + Tailwind, deployed as a static site.

## Editing content

| What | Where |
| --- | --- |
| Prices, packages, add-ons, time slots, FAQ, testimonials, contact info | `src/data/site.ts` |
| Portfolio photos | `src/assets/portfolio/<category>/` (see the README there) |
| Page title and link-preview text | `index.html` |
| Link-preview image | `public/og-image.jpg` (1200×630 works best) |

## Booking requests

The `/book` form emails each request through [Web3Forms](https://web3forms.com):

1. Create a free access key at web3forms.com using the email that should receive bookings.
2. Copy `.env.example` to `.env` and set `VITE_WEB3FORMS_KEY`.
3. On the host (Netlify, Vercel or Railway), add the same variable and redeploy.

Without a key the form shows an error that points visitors to the contact email.

The form sends a request, not a confirmed booking. Two people can ask for the same date, so each request is confirmed by hand.

## Development

```sh
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
npm run lint
```

## Deploying

- **Netlify:** build command `npm run build`, publish directory `dist`. `public/_redirects` sends `/book` to the app.
- **Vercel:** detects Vite automatically. `vercel.json` handles the `/book` rewrite.
- After the first deploy, change `og:image` in `index.html` to the full URL (e.g. `https://yourdomain.com/og-image.jpg`) so link previews show the image.

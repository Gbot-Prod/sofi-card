import { env } from '../../env.ts'
import type { Email } from './index.ts'

// Resend's HTTP API. Only usable once a domain is verified there.
export function resendTransport() {
  return async (e: Email & { from: string }) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: e.from, to: [e.to], subject: e.subject, html: e.html, text: e.text, reply_to: e.replyTo }),
    })
    if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`)
  }
}

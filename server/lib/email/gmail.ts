import nodemailer from 'nodemailer'
import { env } from '../../env.ts'
import type { Email } from './index.ts'

// Gmail SMTP with an App Password (needs 2-step verification on the account).
export function gmailTransport() {
  const smtp = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
  })
  return async (e: Email & { from: string }) => {
    await smtp.sendMail({ from: e.from, to: e.to, subject: e.subject, html: e.html, text: e.text, replyTo: e.replyTo })
  }
}

import { env } from '../../env.ts'

export type Email = {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}

type Transport = (email: Email & { from: string }) => Promise<void>

let transport: Promise<Transport> | undefined

async function load(): Promise<Transport> {
  switch (env.EMAIL_PROVIDER) {
    case 'gmail':
      return (await import('./gmail.ts')).gmailTransport()
    case 'resend':
      return (await import('./resend.ts')).resendTransport()
    default:
      return async (e) => {
        console.log(`\n── email (console) ──\nTo: ${e.to}\nSubject: ${e.subject}${e.replyTo ? `\nReply-To: ${e.replyTo}` : ''}\n\n${e.text}\n──\n`)
      }
  }
}

/** Sends through the provider chosen by EMAIL_PROVIDER. Throws on failure; callers decide whether that matters. */
export async function sendEmail(email: Email) {
  transport ??= load()
  await (await transport)({ ...email, from: env.EMAIL_FROM })
}

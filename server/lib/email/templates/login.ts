import { render } from './layout.ts'

export const loginEmail = (link: string) => ({
  subject: 'Your Sophenema admin sign-in link',
  ...render('Sign in to the admin', [
    { p: 'Tap the button to sign in. The link works once and expires in 15 minutes.' },
    { button: { href: link, label: 'Sign in' } },
    { note: "If you didn't ask for this, ignore this email. Nobody can sign in without the link." },
  ]),
})

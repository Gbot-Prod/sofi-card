import { formatRange } from '../../../../shared/format.ts'
import { render, type Block } from './layout.ts'

export type BookingForEmail = {
  ref: string
  name: string
  email: string
  phone: string
  date: string
  shootType: string
  location: string
  notes: string
  portfolioOptOut: boolean
  packageName: string
  addOns: { name: string; qty: number; unit: string | null }[]
  estTotalMin: number
  estTotalMax: number
  agreedTotal: number | null
  depositAmount: number | null
}

const php = (n: number) => `₱${n.toLocaleString('en-PH')}`
const first = (name: string) => name.trim().split(/\s+/)[0]

export function longDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

const addOnText = (b: BookingForEmail) => (b.addOns.length ? b.addOns.map((a) => (a.unit ? `${a.name} × ${a.qty}` : a.name)).join('\n') : 'None')
const estimate = (b: BookingForEmail) => formatRange(b.estTotalMin, b.estTotalMax).replace('PHP ', '₱')

const summary = (b: BookingForEmail): Block => ({
  rows: [
    ['Reference', b.ref],
    ['Date', longDate(b.date)],
    ['Project type', b.shootType],
    ['Package', b.packageName],
    ['Add-ons', addOnText(b)],
    ['Location', b.location],
    b.agreedTotal != null ? ['Total', php(b.agreedTotal)] : ['Estimated total', estimate(b)],
  ],
})

const balance = (b: BookingForEmail) => (b.agreedTotal ?? 0) - (b.depositAmount ?? 0)

export const bookingEmails = {
  newRequestToAdmin: (b: BookingForEmail, adminLink: string) => ({
    subject: `New request: ${b.name}, ${longDate(b.date)}`,
    ...render('New booking request', [
      {
        rows: [
          ['Client', b.name],
          ['Email', b.email],
          ['Phone', b.phone],
          ['Date', longDate(b.date)],
          ['Project type', b.shootType],
          ['Package', b.packageName],
          ['Add-ons', addOnText(b)],
          ['Location', b.location],
          ['Estimate', estimate(b)],
          ['Portfolio use', b.portfolioOptOut ? "No: don't use the photos in your portfolio" : 'OK'],
          ['Notes', b.notes || '—'],
        ],
      },
      { button: { href: adminLink, label: 'Open in admin' } },
      { note: 'Reply to this email to answer the client directly.' },
    ]),
  }),

  requestReceived: (b: BookingForEmail, manageLink: string, depositAmount: number) => ({
    subject: `Request received (${b.ref}): not booked yet`,
    ...render(`Thanks, ${first(b.name)}!`, [
      { p: `Your request for ${longDate(b.date)} is with Sophia. It isn't booked yet.` },
      { p: `If the date is free, she'll accept it and send payment details for the ${php(depositAmount)} reservation deposit. Your date is confirmed once the deposit is received.` },
      summary(b),
      { button: { href: manageLink, label: 'View or cancel your request' } },
      { note: 'Keep this email: the link above is private to you.' },
    ]),
  }),

  accepted: (b: BookingForEmail, manageLink: string, paymentInstructions: string, dueHours: number, reminder = false) => ({
    subject: reminder ? `Reminder: deposit for ${longDate(b.date)} (${b.ref})` : `Your date is held: ${longDate(b.date)} (${b.ref})`,
    ...render(reminder ? 'A gentle reminder about your deposit' : `Good news, ${first(b.name)}!`, [
      {
        p: reminder
          ? `Sophia is still holding ${longDate(b.date)} for you. To confirm it, please send the ${php(b.depositAmount ?? 0)} reservation deposit.`
          : `Sophia accepted your request and is holding ${longDate(b.date)} for you until the deposit arrives.`,
      },
      { rows: [['Total', php(b.agreedTotal ?? 0)], ['Deposit (non-refundable)', php(b.depositAmount ?? 0)], ['Balance, due on or before the shoot', php(balance(b))]] },
      { p: `Please send the deposit within ${Math.round(dueHours / 24)} days:` },
      { p: paymentInstructions || 'Sophia will message you with payment details.' },
      { p: 'Your booking is confirmed once the deposit is received (contract 2.1).' },
      { button: { href: manageLink, label: 'View your booking' } },
    ]),
  }),

  confirmed: (b: BookingForEmail, manageLink: string) => ({
    subject: `You're booked! ${longDate(b.date)} (${b.ref})`,
    ...render("You're booked!", [
      { p: `Deposit received, thank you ${first(b.name)}. ${longDate(b.date)} is yours.` },
      { rows: [['Total', php(b.agreedTotal ?? 0)], ['Deposit received', php(b.depositAmount ?? 0)], ['Balance, due on or before the shoot', php(balance(b))]] },
      { p: 'Sophia will be in touch about the concept, outfits and timing.' },
      { button: { href: manageLink, label: 'View, cancel or reschedule' } },
      { note: 'One free reschedule is allowed with at least 5 days’ notice (contract 2.4).' },
    ]),
  }),

  declined: (b: BookingForEmail, message?: string) => ({
    subject: `About your request for ${longDate(b.date)} (${b.ref})`,
    ...render(`Hi ${first(b.name)},`, [
      { p: `Sorry, Sophia can't take your request for ${longDate(b.date)}.` },
      ...(message ? [{ p: message } as Block] : []),
      { p: 'You are welcome to request another date anytime.' },
    ]),
  }),

  cancelledByClientToAdmin: (b: BookingForEmail, depositWasPaid: boolean, reason: string | undefined, adminLink: string) => ({
    subject: `Cancelled by client: ${b.name}, ${longDate(b.date)}`,
    ...render('A client cancelled', [
      { p: `${b.name} cancelled ${b.ref}. ${longDate(b.date)} is free again.` },
      { p: depositWasPaid ? 'The deposit was paid and is forfeited (contract 2.4).' : 'No deposit had been paid.' },
      ...(reason ? [{ rows: [['Reason', reason]] } as Block] : []),
      { button: { href: adminLink, label: 'Open in admin' } },
    ]),
  }),

  cancelledByClient: (b: BookingForEmail, depositWasPaid: boolean) => ({
    subject: `Cancelled: ${longDate(b.date)} (${b.ref})`,
    ...render('Your booking is cancelled', [
      { p: `Your booking for ${longDate(b.date)} is cancelled.` },
      ...(depositWasPaid ? [{ p: 'As agreed in the contract (2.4), the reservation deposit is non-refundable.' } as Block] : []),
      { p: 'Hope to shoot with you another time.' },
    ]),
  }),

  cancelledByAdmin: (b: BookingForEmail, depositWasPaid: boolean, message?: string) => ({
    subject: `Your booking for ${longDate(b.date)} is cancelled (${b.ref})`,
    ...render(`Hi ${first(b.name)},`, [
      { p: `Sorry, Sophia had to cancel your booking for ${longDate(b.date)}.` },
      ...(message ? [{ p: message } as Block] : []),
      ...(depositWasPaid ? [{ p: `Your ${php(b.depositAmount ?? 0)} deposit will be refunded in full (contract 2.4).` } as Block] : []),
    ]),
  }),

  rescheduleRequested: (b: BookingForEmail, toDate: string, requiresNewDeposit: boolean, adminLink: string) => ({
    subject: `Reschedule request: ${b.name}, ${longDate(b.date)} → ${longDate(toDate)}`,
    ...render('Reschedule request', [
      { rows: [['Client', b.name], ['From', longDate(b.date)], ['To', longDate(toDate)], ['New deposit needed', requiresNewDeposit ? 'Yes (second reschedule)' : 'No']] },
      { button: { href: adminLink, label: 'Approve or decline' } },
    ]),
  }),

  rescheduleApproved: (b: BookingForEmail, newDate: string, requiresNewDeposit: boolean, manageLink: string) => ({
    subject: `New date confirmed: ${longDate(newDate)} (${b.ref})`,
    ...render('Your new date', [
      { p: `Sophia approved your reschedule. Your shoot is now on ${longDate(newDate)}.` },
      ...(requiresNewDeposit ? [{ p: 'As this is your second reschedule, a new deposit is needed to secure the date. Sophia will send the details.' } as Block] : []),
      { button: { href: manageLink, label: 'View your booking' } },
    ]),
  }),

  rescheduleDeclined: (b: BookingForEmail, toDate: string, message?: string) => ({
    subject: `About your reschedule request (${b.ref})`,
    ...render(`Hi ${first(b.name)},`, [
      { p: `Sorry, Sophia can't move your shoot to ${longDate(toDate)}. Your booking stays on ${longDate(b.date)}.` },
      ...(message ? [{ p: message } as Block] : []),
    ]),
  }),
}

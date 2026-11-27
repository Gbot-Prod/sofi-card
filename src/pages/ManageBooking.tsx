import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { addDays, minBookingDate } from '../../shared/booking.ts'
import type { ManageView } from '../../shared/bookings.ts'
import { formatRange, addOnLabel } from '../../shared/format.ts'
import Calendar, { useUnavailable } from '../components/Calendar'
import { cancelBooking, formatDate, getBooking, requestReschedule, BookingError } from '../lib/booking'

const php = (n: number) => `PHP ${n.toLocaleString('en-PH')}`

const STATUS_TEXT: Record<ManageView['status'], string> = {
  pending: 'Request sent. Waiting for Sophia to reply.',
  accepted: 'Accepted. Your date is held until the deposit arrives.',
  confirmed: "You're booked!",
  completed: 'Shoot done. Thank you!',
  no_show: 'Marked as a no-show.',
  declined: "Sophia couldn't take this date.",
  cancelled: 'Cancelled.',
}

function Timeline({ v }: { v: ManageView }) {
  const steps = ['Requested', 'Accepted', 'Deposit received', 'Shoot']
  const reached = { pending: 1, accepted: 2, confirmed: 3, completed: 4, no_show: 3, declined: 1, cancelled: 0 }[v.status]
  return (
    <ol className="mt-6 grid grid-cols-4 gap-2 text-center text-xs" aria-label="Booking progress">
      {steps.map((s, i) => {
        const done = i < reached
        return (
          <li key={s} className="flex flex-col items-center gap-1.5" aria-current={i === reached - 1 ? 'step' : undefined}>
            <span className={`grid h-8 w-8 place-items-center rounded-full text-sm font-semibold ${done ? 'bg-rose text-white' : 'border border-line-strong bg-white text-muted'}`}>
              {done ? '✓' : i + 1}
            </span>
            <span className={done ? 'text-plum' : 'text-muted'}>{s}</span>
          </li>
        )
      })}
    </ol>
  )
}

function Reschedule({ v, onDone, refT, refCode }: { v: ManageView; onDone: (v: ManageView) => void; refT: string; refCode: string }) {
  const min = addDays(minBookingDate(), Math.ceil(v.rescheduleNoticeHours / 24))
  const [month, setMonth] = useState(min)
  const [date, setDate] = useState('')
  const [ack, setAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const availability = useUnavailable(month)
  const check = v.actions.reschedule

  if (!check.allowed) return <p className="text-sm text-muted">{check.reason}</p>
  const needsAck = check.requiresNewDeposit

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      onDone(await requestReschedule(refCode, refT, date, ack))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">
        You can move your shoot once for free with at least {Math.round(v.rescheduleNoticeHours / 24)} days' notice. Sophia confirms the new date; until then your
        booking stays on {formatDate(v.date)}.
      </p>
      {needsAck && <p className="rounded-xl bg-tint p-3 text-sm">{check.warning}</p>}
      <Calendar label="New date" month={month} onMonthChange={setMonth} min={min} max={addDays(min, 365)} value={date} onSelect={setDate} isDisabled={(d) => d === v.date || (availability?.dates.has(d) ?? false)} />
      {needsAck && (
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none accent-rose" />
          I understand the new date needs a new deposit.
        </label>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="button" className="btn-primary justify-self-start" disabled={!date || busy || (needsAck && !ack)} onClick={submit}>
        {busy ? 'Sending…' : date ? `Request ${formatDate(date)}` : 'Pick a new date'}
      </button>
    </div>
  )
}

function Cancel({ v, onDone, refT, refCode }: { v: ManageView; onDone: (v: ManageView) => void; refT: string; refCode: string }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [confirmForfeit, setConfirmForfeit] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const check = v.actions.cancel
  if (!check.allowed) return null

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      onDone(await cancelBooking(refCode, refT, { reason: reason || undefined, confirmForfeit }))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  if (!open)
    return (
      <button type="button" className="btn-outline" onClick={() => setOpen(true)}>
        Cancel {v.status === 'pending' ? 'request' : 'booking'}
      </button>
    )

  return (
    <div className="grid gap-3 rounded-2xl border border-red-200 bg-red-50/60 p-4">
      {check.forfeitsDeposit && <p className="font-semibold text-red-800">{check.warning}</p>}
      <label htmlFor="reason" className="text-sm font-semibold">Reason <span className="font-normal text-muted">(optional)</span></label>
      <textarea id="reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-xl border border-line-strong bg-white p-3 text-base" />
      {check.forfeitsDeposit && (
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={confirmForfeit} onChange={(e) => setConfirmForfeit(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none accent-rose" />
          I understand my deposit won't be refunded.
        </label>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || (check.forfeitsDeposit && !confirmForfeit)} onClick={submit} className="btn min-h-12 bg-red-700 text-white hover:bg-red-800">
          {busy ? 'Cancelling…' : 'Yes, cancel'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-outline">Keep it</button>
      </div>
    </div>
  )
}

export default function ManageBooking() {
  const { ref = '' } = useParams()
  const [params] = useSearchParams()
  const t = params.get('t') ?? ''
  const [view, setView] = useState<ManageView | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = `Booking ${ref} · Sophenema`
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.append(robots)
    return () => robots.remove()
  }, [ref])

  useEffect(() => {
    let live = true
    getBooking(ref, t)
      .then((v) => live && setView(v))
      .catch((e) => live && setError(e instanceof BookingError && e.status === 404 ? "We couldn't find that booking. Check the link in your email." : String(e.message ?? e)))
    return () => {
      live = false
    }
  }, [ref, t])

  if (error)
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 sm:px-8">
        <h1 className="display text-4xl">Booking not found</h1>
        <p className="mt-4 text-muted">{error}</p>
      </main>
    )
  if (!view) return <main className="mx-auto max-w-2xl px-4 py-16 text-muted sm:px-8">Loading…</main>

  const v = view
  const closed = ['completed', 'no_show', 'declined', 'cancelled'].includes(v.status)

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 pt-10 pb-24 sm:px-8">
      <div>
        <p className="eyebrow">Your booking · {v.ref}</p>
        <h1 className="display mt-2 text-[clamp(2.4rem,7vw,3.5rem)]">{formatDate(v.date)}</h1>
        <p className="mt-3 text-lg">{STATUS_TEXT[v.status]}</p>
        {v.status !== 'cancelled' && v.status !== 'declined' && <Timeline v={v} />}
      </div>

      {v.pendingReschedule && (
        <p className="rounded-2xl bg-tint p-4">
          You asked to move to <strong>{formatDate(v.pendingReschedule.toDate)}</strong>. Sophia will confirm by email.
          {v.pendingReschedule.requiresNewDeposit && ' A new deposit is needed for the new date.'}
        </p>
      )}

      <dl className="grid gap-3 rounded-2xl border border-line bg-white p-6 text-sm">
        <div className="flex justify-between gap-4"><dt className="text-muted">Project type</dt><dd>{v.shootType.replace(/-/g, ' ')}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Package</dt><dd>{v.packageName}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Add-ons</dt><dd className="text-right">{v.addOns.map((a) => addOnLabel({ ...a, priceMax: a.priceMax ?? undefined, unit: a.unit ?? undefined }, a.qty)).join(', ') || 'None'}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Location</dt><dd className="text-right">{v.location}</dd></div>
        {v.agreedTotal != null ? (
          <>
            <div className="flex justify-between gap-4 border-t border-line pt-3 font-semibold"><dt>Total</dt><dd>{php(v.agreedTotal)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Deposit {v.depositReceived ? '(received)' : '(due now)'}</dt><dd>{php(v.depositAmount ?? 0)}</dd></div>
            {v.balance != null && <div className="flex justify-between gap-4"><dt className="text-muted">Balance, due on or before the shoot</dt><dd>{php(v.balance)}</dd></div>}
          </>
        ) : (
          <div className="flex justify-between gap-4 border-t border-line pt-3 font-semibold"><dt>Estimated total</dt><dd>{formatRange(v.estTotalMin, v.estTotalMax)}</dd></div>
        )}
      </dl>

      {!closed && (
        <>
          <section className="grid gap-3">
            <h2 className="text-xl font-semibold">Request a new date</h2>
            <Reschedule v={v} onDone={setView} refT={t} refCode={v.ref} />
          </section>
          <section className="grid gap-3">
            <h2 className="text-xl font-semibold">Cancel</h2>
            <Cancel v={v} onDone={setView} refT={t} refCode={v.ref} />
          </section>
        </>
      )}

      <section className="rounded-2xl bg-tint p-5">
        <h2 className="font-semibold">Questions?</h2>
        <p className="mt-1 text-sm text-muted">Message Sophia anytime.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={`mailto:${v.contact.email}?subject=${encodeURIComponent(`Booking ${v.ref}`)}`} className="btn-outline bg-white">Email</a>
          <a href={`tel:${v.contact.phone.replace(/\s/g, '')}`} className="btn-outline bg-white">Call</a>
        </div>
      </section>
    </main>
  )
}

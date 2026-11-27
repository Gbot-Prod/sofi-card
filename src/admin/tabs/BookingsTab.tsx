import { useCallback, useEffect, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router'
import { addDays, manilaDate } from '../../../shared/booking.ts'
import type { AdminBookingDetail, AdminBookingRow, CalendarDay } from '../../../shared/bookings.ts'
import { formatRange } from '../../../shared/format.ts'
import type { BookingStatus } from '../../../shared/policy.ts'
import Calendar from '../../components/Calendar'
import { formatDate } from '../../lib/booking'
import { api, errorText } from '../api'
import { useAdmin } from '../context'
import { Card, Field, inputCls, NumberInput } from '../ui'

const php = (n: number) => `₱${n.toLocaleString('en-PH')}`
const when = (iso: string) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })
const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

const TABS: { key: string; label: string; statuses: BookingStatus[] }[] = [
  { key: 'requests', label: 'Requests', statuses: ['pending'] },
  { key: 'deposit', label: 'Awaiting deposit', statuses: ['accepted'] },
  { key: 'upcoming', label: 'Upcoming', statuses: ['confirmed'] },
  { key: 'past', label: 'Past', statuses: ['completed', 'no_show'] },
  { key: 'closed', label: 'Closed', statuses: ['declined', 'cancelled'] },
]

const STATUS_LABEL: Record<BookingStatus, string> = {
  pending: 'Request',
  accepted: 'Awaiting deposit',
  confirmed: 'Confirmed',
  completed: 'Completed',
  no_show: 'No-show',
  declined: 'Declined',
  cancelled: 'Cancelled',
}

const EVENT_LABEL: Record<string, string> = {
  created: 'Request received',
  accepted: 'Accepted',
  deposit_received: 'Deposit received',
  deposit_reminder_sent: 'Deposit reminder sent',
  balance_paid: 'Balance paid',
  declined: 'Declined',
  cancelled: 'Cancelled',
  refunded: 'Refund recorded',
  completed: 'Completed',
  no_show: 'Marked no-show',
  edited: 'Edited',
  reschedule_requested: 'Reschedule requested',
  reschedule_approved: 'Reschedule approved',
  reschedule_declined: 'Reschedule declined',
  email_failed: 'Email failed to send',
}

function Badge({ status, overdue }: { status: BookingStatus; overdue?: boolean }) {
  const tone =
    overdue ? 'bg-red-100 text-red-800' : status === 'confirmed' ? 'bg-rose text-white' : status === 'pending' ? 'bg-plum text-blush' : status === 'accepted' ? 'bg-tint' : 'bg-white text-muted border border-line'
  return <span className={`rounded-full px-2 py-0.5 text-xs whitespace-nowrap ${tone}`}>{overdue ? 'Deposit overdue' : STATUS_LABEL[status]}</span>
}

// ── List ───────────────────────────────────────────────────────────────

function BookingList() {
  const [tab, setTab] = useState('requests')
  const [rows, setRows] = useState<AdminBookingRow[] | null>(null)
  const [refunds, setRefunds] = useState<AdminBookingRow[]>([])
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const all = await api<AdminBookingRow[]>('GET', '/admin/bookings')
      setRows(all)
      setRefunds(all.filter((b) => b.refundDue && !b.refunded))
    } catch (e) {
      setError(errorText(e))
    }
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const current = TABS.find((t) => t.key === tab)!
  const count = (t: (typeof TABS)[number]) => rows?.filter((b) => t.statuses.includes(b.status)).length ?? 0
  let list = rows?.filter((b) => current.statuses.includes(b.status)) ?? []
  if (tab === 'deposit') list = [...list].sort((a, b) => Number(b.depositOverdue) - Number(a.depositOverdue))
  if (tab === 'past' || tab === 'closed') list = [...list].reverse()
  const reschedules = rows?.reduce((s, b) => s + b.pendingReschedules, 0) ?? 0

  return (
    <div className="grid gap-5">
      <div className="flex items-end justify-between gap-3">
        <h1 className="display text-4xl">Bookings</h1>
        <div className="flex rounded-full border border-line-strong bg-white p-1 text-sm">
          {(['list', 'calendar'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={`min-h-9 rounded-full px-4 capitalize ${view === v ? 'bg-plum text-blush' : ''}`}>
              {v}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {refunds.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
          <p className="font-semibold text-red-800">Owed refunds</p>
          <ul className="mt-2 grid gap-1 text-sm">
            {refunds.map((b) => (
              <li key={b.id}>
                <Link to={b.id} className="underline">{b.name} · {b.ref}</Link> — you cancelled after the deposit, so it's refunded in full.
              </li>
            ))}
          </ul>
        </div>
      )}
      {reschedules > 0 && (
        <p className="rounded-2xl bg-tint p-3 text-sm">
          {reschedules} reschedule request{reschedules > 1 ? 's' : ''} waiting: see <button className="underline" onClick={() => setTab('upcoming')}>Upcoming</button>.
        </p>
      )}

      {view === 'calendar' ? (
        <BookingCalendar />
      ) : (
        <>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist">
            {TABS.map((t) => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} type="button" onClick={() => setTab(t.key)} className={`min-h-11 flex-none rounded-full border px-4 text-sm ${tab === t.key ? 'border-plum bg-plum text-blush' : 'border-line-strong bg-white'}`}>
                {t.label} <span className="opacity-60">{count(t)}</span>
              </button>
            ))}
          </div>
          {!rows ? (
            <p className="text-muted">Loading…</p>
          ) : list.length === 0 ? (
            <Card><p className="text-muted">Nothing here.</p></Card>
          ) : (
            <ul className="grid gap-2">
              {list.map((b) => (
                <li key={b.id}>
                  <Link to={b.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 hover:border-line-strong">
                    <div className="w-14 flex-none text-center">
                      <p className="text-xs text-muted uppercase">{shortDate(b.date).split(' ')[0].replace(',', '')}</p>
                      <p className="display text-2xl">{Number(b.date.slice(8))}</p>
                      <p className="text-xs text-muted">{shortDate(b.date).split(' ')[1]}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{b.name}</p>
                      <p className="truncate text-sm text-muted">{b.packageName} · {b.shootType.replace(/-/g, ' ')} · {b.agreedTotal != null ? php(b.agreedTotal) : formatRange(b.estTotalMin, b.estTotalMax)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge status={b.status} overdue={b.depositOverdue} />
                      {b.pendingReschedules > 0 && <span className="rounded-full bg-tint px-2 py-0.5 text-xs">Reschedule?</span>}
                      {b.refundDue && !b.refunded && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">Refund owed</span>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

// ── Calendar (held, blocked, pending dots; tap to block) ───────────────

function BookingCalendar() {
  const today = manilaDate()
  const [month, setMonth] = useState(today)
  const [days, setDays] = useState<Map<string, CalendarDay>>(new Map())
  const [picked, setPicked] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    const from = `${month.slice(0, 7)}-01`
    const list = await api<CalendarDay[]>('GET', `/admin/bookings/calendar?from=${from}&to=${addDays(from, 41)}`)
    setDays(new Map(list.map((d) => [d.date, d])))
  }, [month])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch((e) => setError(errorText(e)))
  }, [load])

  const day = picked ? days.get(picked) : undefined
  const toggleBlock = async () => {
    if (!picked) return
    setError(null)
    try {
      if (day?.blocked !== undefined) await api('DELETE', `/admin/blocked-dates/${picked}`)
      else await api('PUT', `/admin/blocked-dates/${picked}`, { reason: prompt('Reason (optional, only you see it)') ?? undefined })
      await load()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <div className="grid gap-4">
      <Calendar
        label="Bookings calendar"
        month={month}
        onMonthChange={setMonth}
        min={addDays(today, -365)}
        value={picked ?? undefined}
        onSelect={setPicked}
        dayClass={(d) => {
          const x = days.get(d)
          if (x?.held?.status === 'confirmed') return 'bg-rose/15'
          if (x?.held) return 'bg-tint'
          if (x?.blocked !== undefined) return 'bg-line/60 text-muted'
          return ''
        }}
        renderDay={(d) => {
          const x = days.get(d)
          return x?.pending ? <span className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-plum" aria-label={`${x.pending} pending`} /> : null
        }}
      />
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-rose/15 align-middle" />Confirmed</span>
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-tint align-middle" />Held (awaiting deposit)</span>
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-line/60 align-middle" />Blocked</span>
        <span><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-plum align-middle" /> Pending requests</span>
      </p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {picked && (
        <Card title={formatDate(picked)}>
          {day?.held ? (
            <button type="button" className="text-left underline" onClick={() => navigate(day.held!.id)}>
              {day.held.name} · {day.held.ref} · {STATUS_LABEL[day.held.status]}
            </button>
          ) : (
            <p className="text-muted">{day?.blocked !== undefined ? `Blocked${day.blocked ? `: ${day.blocked}` : ''}` : 'Free'}</p>
          )}
          {!!day?.pending && <p className="mt-1 text-sm text-muted">{day.pending} pending request{day.pending > 1 ? 's' : ''} for this date.</p>}
          {!day?.held && (
            <button type="button" className="btn-outline mt-3" onClick={toggleBlock}>
              {day?.blocked !== undefined ? 'Unblock date' : 'Block date'}
            </button>
          )}
        </Card>
      )}
    </div>
  )
}

// ── Detail ─────────────────────────────────────────────────────────────

function BookingDetail() {
  const { id = '' } = useParams()
  const { content, notify } = useAdmin()
  const [b, setB] = useState<AdminBookingDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [agreed, setAgreed] = useState('')
  const [method, setMethod] = useState('GCash')
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    try {
      const d = await api<AdminBookingDetail>('GET', `/admin/bookings/${id}`)
      setB(d)
      setAgreed(String(d.agreedTotal ?? d.estTotalMin))
      setNote(d.adminNote)
    } catch (e) {
      setError(errorText(e))
    }
  }, [id])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const act = async (path: string, body: unknown, message: string, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return
    setBusy(true)
    setError(null)
    try {
      await api('POST', path, body)
      await load()
      notify(message)
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  const ask = (q: string) => {
    const v = prompt(q)
    return v === null ? null : { message: v.trim() || undefined }
  }

  if (!b) return <p className="text-muted">{error ?? 'Loading…'}</p>
  const pendingRs = b.reschedules.filter((r) => r.status === 'pending')
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  )

  return (
    <div className="grid gap-5">
      <Link to=".." relative="path" className="text-sm text-muted">← All bookings</Link>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge status={b.status} overdue={b.depositOverdue} />
          <span className="text-sm text-muted">{b.ref}</span>
        </div>
        <h1 className="display mt-2 text-4xl">{b.name}</h1>
        <p className="mt-1 text-lg">{formatDate(b.date)}</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {b.refundDue && !b.refundedAt && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
          <p className="font-semibold text-red-800">Refund owed: {php(b.depositAmount ?? 0)}</p>
          <p className="text-sm">You cancelled after the deposit, so it's refunded in full (contract 2.4).</p>
          <button type="button" disabled={busy} className="btn-outline mt-3 bg-white" onClick={() => act(`/admin/bookings/${b.id}/refunded`, {}, 'Refund recorded')}>Mark refunded</button>
        </div>
      )}

      {pendingRs.map((r) => (
        <Card key={r.id} title="Reschedule request">
          <p>
            {formatDate(r.fromDate)} → <strong>{formatDate(r.toDate)}</strong>
          </p>
          {r.requiresNewDeposit && <p className="mt-1 text-sm text-red-800">Second reschedule: approving puts the booking back to "awaiting deposit".</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} className="btn-primary" onClick={() => act(`/admin/reschedules/${r.id}/approve`, {}, 'Date moved')}>Approve</button>
            <button type="button" disabled={busy} className="btn-outline" onClick={() => { const m = ask('Message to the client (optional)'); if (m) void act(`/admin/reschedules/${r.id}/decline`, m, 'Reschedule declined') }}>Decline</button>
          </div>
        </Card>
      ))}

      {/* Context-dependent actions */}
      {b.status === 'pending' && (
        <Card title="Accept this request?">
          <Field label="Agreed total (PHP)" id="agreed" hint={`Estimate ${formatRange(b.estTotalMin, b.estTotalMax)}`}>
            <NumberInput id="agreed" value={agreed} onChange={(e) => setAgreed(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <p className="mt-2 text-sm text-muted">Holds the date and emails the client the {php(content.settings.depositAmount)} deposit and payment instructions.</p>
          {b.sameDatePending.length > 0 && (
            <p className="mt-2 rounded-xl bg-tint p-3 text-sm">
              {b.sameDatePending.length} other request{b.sameDatePending.length > 1 ? 's' : ''} for this date: {b.sameDatePending.map((o) => o.name).join(', ')}. Decline them after accepting.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy || !agreed} className="btn-primary" onClick={() => act(`/admin/bookings/${b.id}/accept`, { agreedTotal: Number(agreed) }, 'Accepted. Payment details sent.')}>Accept</button>
            <button type="button" disabled={busy} className="btn-outline" onClick={() => { const m = ask('Message to the client (optional)'); if (m) void act(`/admin/bookings/${b.id}/decline`, m, 'Declined') }}>Decline</button>
          </div>
        </Card>
      )}

      {b.status === 'accepted' && (
        <Card title={b.depositOverdue ? 'Deposit overdue' : 'Waiting for the deposit'}>
          <p className="text-sm text-muted">Accepted {b.acceptedAt && when(b.acceptedAt)}. The date is held until you cancel.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[12rem_auto] sm:items-end">
            <Field label="Paid with" id="method">
              <select id="method" value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
                {['GCash', 'Maya', 'Bank transfer', 'Cash', 'Other'].map((m) => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <button type="button" disabled={busy} className="btn-primary" onClick={() => act(`/admin/bookings/${b.id}/deposit-received`, { method }, 'Confirmed. Client emailed.')}>Deposit received</button>
          </div>
          <button type="button" disabled={busy} className="btn-outline mt-3" onClick={() => act(`/admin/bookings/${b.id}/remind-deposit`, {}, 'Reminder sent')}>Send reminder</button>
        </Card>
      )}

      {b.status === 'confirmed' && (
        <Card title="Confirmed">
          <div className="flex flex-wrap gap-2">
            {!b.balancePaidAt && <button type="button" disabled={busy} className="btn-outline" onClick={() => act(`/admin/bookings/${b.id}/balance-paid`, {}, 'Balance recorded')}>Balance paid</button>}
            <button type="button" disabled={busy} className="btn-primary" onClick={() => act(`/admin/bookings/${b.id}/complete`, {}, 'Marked complete')}>Shoot done</button>
            <button type="button" disabled={busy} className="btn-outline" onClick={() => act(`/admin/bookings/${b.id}/no-show`, {}, 'Marked no-show', 'Mark as no-show? The deposit is forfeited (contract 2.8).')}>No-show</button>
          </div>
        </Card>
      )}

      <Card title="Details">
        <dl className="divide-y divide-line text-sm">
          {row('Email', <a className="underline" href={`mailto:${b.email}?subject=${encodeURIComponent(`Your shoot on ${formatDate(b.date)}`)}`}>{b.email}</a>)}
          {row('Phone', <a className="underline" href={`tel:${b.phone.replace(/\s/g, '')}`}>{b.phone}</a>)}
          {row('Project type', b.shootType.replace(/-/g, ' '))}
          {row('Location', b.location)}
          {row('Package', `${b.packageName} · ${php(b.packagePrice)} · ${b.packageHours} h · ${b.packagePhotos} photos`)}
          {row('Add-ons', b.addOns.map((a) => (a.unit ? `${a.name} × ${a.qty}` : a.name)).join(', ') || 'None')}
          {row('Estimate', formatRange(b.estTotalMin, b.estTotalMax))}
          {b.agreedTotal != null && row('Agreed total', php(b.agreedTotal))}
          {b.depositAmount != null && row('Deposit', `${php(b.depositAmount)} · ${b.depositReceivedAt ? `received ${when(b.depositReceivedAt)}${b.depositMethod ? ` (${b.depositMethod})` : ''}` : 'not received'}`)}
          {b.balance != null && row('Balance', `${php(b.balance)} · ${b.balancePaidAt ? `paid ${when(b.balancePaidAt)}` : 'due on or before the shoot'}`)}
          {row('Portfolio use', b.portfolioOptOut ? <strong className="text-red-800">Client opted out</strong> : 'OK')}
          {row('Terms agreed', `Version ${b.termsVersion}`)}
          {b.cancelledAt && row('Cancelled', `${when(b.cancelledAt)} by ${b.cancelledBy === 'admin' ? 'you' : 'the client'}${b.cancelReason ? `: ${b.cancelReason}` : ''}`)}
        </dl>
        {b.notes && <p className="mt-3 rounded-xl bg-tint p-3 text-sm whitespace-pre-line">{b.notes}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="contract" className="btn-outline">Contract</Link>
          {['pending', 'accepted', 'confirmed'].includes(b.status) && (
            <button
              type="button"
              disabled={busy}
              className="min-h-12 px-3 text-sm text-red-700"
              onClick={() => {
                const m = ask(b.depositReceivedAt ? 'Cancel this booking? The deposit will be marked to refund in full. Message to the client (optional):' : 'Cancel this booking? Message to the client (optional):')
                if (m) void act(`/admin/bookings/${b.id}/cancel`, m, 'Booking cancelled')
              }}
            >
              Cancel booking
            </button>
          )}
        </div>
      </Card>

      <Card title="Private note">
        <textarea aria-label="Private note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="Only you see this" />
        {note !== b.adminNote && (
          <button
            type="button"
            className="btn-primary mt-3"
            onClick={async () => {
              try {
                await api('PATCH', `/admin/bookings/${b.id}`, { adminNote: note })
                await load()
                notify('Note saved')
              } catch (e) {
                setError(errorText(e))
              }
            }}
          >
            Save note
          </button>
        )}
      </Card>

      <Card title="History">
        <ol className="grid gap-3 border-l-2 border-line pl-4 text-sm">
          {b.events.map((e) => (
            <li key={e.id}>
              <p className={e.type === 'email_failed' ? 'font-semibold text-red-800' : 'font-medium'}>{EVENT_LABEL[e.type] ?? e.type}</p>
              <p className="text-xs text-muted">
                {when(e.createdAt)} · {e.actor === 'admin' ? 'you' : e.actor}
                {typeof e.data.to === 'string' && e.type.startsWith('reschedule') ? ` · to ${formatDate(e.data.to)}` : ''}
                {typeof e.data.message === 'string' ? ` · “${e.data.message}”` : ''}
                {typeof e.data.reason === 'string' ? ` · “${e.data.reason}”` : ''}
              </p>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}

export default function BookingsTab() {
  return (
    <Routes>
      <Route index element={<BookingList />} />
      <Route path=":id" element={<BookingDetail />} />
    </Routes>
  )
}

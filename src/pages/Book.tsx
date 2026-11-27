import { useEffect, useMemo, useRef, useState, type BaseSyntheticEvent, type ReactNode } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useSearchParams } from 'react-router'
import { z } from 'zod'
import { addDays, calcTotal, makeBookingSchema, minBookingDate } from '../../shared/booking.ts'
import { addOnLabel, formatAddOnPrice, formatAddOnTotal, formatPHP } from '../../shared/format.ts'
import Calendar, { useUnavailable } from '../components/Calendar'
import TermsDialog from '../components/TermsDialog'
import { formatDate, sendBooking, BookingError } from '../lib/booking'
import { useContent, useRefreshContent } from '../lib/content'

// text-base (16px) keeps iOS Safari from zooming in when a field is focused.
const inputCls =
  'mt-1.5 block min-h-12 w-full rounded-xl border border-line-strong bg-white px-3.5 py-2.5 text-base outline-none transition focus:border-rose focus:ring-2 focus:ring-rose/15 aria-[invalid=true]:border-red-700'

const titleCase = (s: string) => s.replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

function Field({ label, id, error, children, hint }: { label: string; id: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {hint && <span className="ml-2 text-sm text-muted">{hint}</span>}
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

function Legend({ n, children }: { n: number; children: ReactNode }) {
  return (
    <legend className="text-xl font-semibold">
      <span className="text-rose">{n}.</span> {children}
    </legend>
  )
}

export default function Book() {
  const content = useContent()
  const refreshContent = useRefreshContent()
  const { packages, addOns, profile, shootTypes, depositAmount } = content
  const [params] = useSearchParams()
  const initialPackage = packages.some((p) => p.id === params.get('package'))
    ? params.get('package')!
    : (packages[1] ?? packages[0]).id
  // termsVersion is added at submit time from the content the client is looking at.
  const schema = useMemo(() => makeBookingSchema(content).omit({ termsVersion: true }), [content])
  type Form = z.infer<typeof schema>

  const [sent, setSent] = useState<{ data: Form; ref: string } | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const [termsOpen, setTermsOpen] = useState(false)
  const min = minBookingDate()
  const [month, setMonth] = useState(min)
  const [availabilityKey, setAvailabilityKey] = useState(0)
  const availability = useUnavailable(month, availabilityKey)
  const topRef = useRef<HTMLHeadingElement>(null)

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      packageId: initialPackage,
      addOns: {},
      date: '',
      shootType: '',
      name: '',
      email: '',
      phone: '',
      location: '',
      notes: '',
      portfolioOptOut: false,
      agreeTerms: false as unknown as true,
    },
  })

  const [packageId, chosenAddOns, date] = useWatch({ control, name: ['packageId', 'addOns', 'date'] })
  const total = calcTotal(content, packageId, chosenAddOns)

  useEffect(() => {
    document.title = sent ? 'Request sent · Sophenema' : 'Book a session · Sophenema'
    return () => {
      document.title = 'Sophenema · Sophia Sargado, Photographer in Taguig'
    }
  }, [sent])

  useEffect(() => window.scrollTo({ top: 0 }), [])

  useEffect(() => {
    if (sent) {
      window.scrollTo({ top: 0 })
      topRef.current?.focus()
    }
  }, [sent])

  const onSubmit = async (data: Form, event?: BaseSyntheticEvent) => {
    setSendError(null)
    const form = event?.target as HTMLFormElement | undefined
    const company = (form?.elements.namedItem('company') as HTMLInputElement | null)?.value ?? ''
    try {
      const { ref } = await sendBooking({ ...data, termsVersion: content.terms.version, company })
      setSent({ data, ref })
    } catch (e) {
      if (e instanceof BookingError && e.code === 'date_taken') {
        setValue('date', '')
        setError('date', { message: 'That date was just taken. Please pick another.' })
        setAvailabilityKey((k) => k + 1)
      } else if (e instanceof BookingError && e.code === 'stale_terms') {
        await refreshContent()
        setValue('agreeTerms', false as unknown as true)
        setTermsOpen(true)
      }
      setSendError(e instanceof Error ? e.message : String(e))
    }
  }

  const err = (name: keyof Form) => {
    const message = errors[name]?.message
    return typeof message === 'string' ? message : undefined
  }
  const aria = (name: keyof Form) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  })

  if (sent) {
    const t = calcTotal(content, sent.data.packageId, sent.data.addOns)
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 sm:px-8">
        <div aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-full bg-rose text-white">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l5 5L20 7" />
          </svg>
        </div>
        <p className="eyebrow mt-6">Request sent · {sent.ref}</p>
        <h1 ref={topRef} tabIndex={-1} className="display mt-2 text-5xl outline-none">
          Thanks, {sent.data.name.split(' ')[0]}!
        </h1>
        <p className="mt-4 text-muted">
          Your request for <strong className="text-plum">{formatDate(sent.data.date)}</strong> is with me. It isn't booked yet: if the date is free, I'll send
          payment details for the {formatPHP(depositAmount)} deposit to <strong className="text-plum">{sent.data.email}</strong>.
        </p>
        <p className="mt-3 text-muted">Check your email for a link to view, cancel or reschedule.</p>
        <dl className="mt-8 grid gap-3 rounded-2xl border border-line bg-white p-6 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-muted">Reference</dt><dd className="font-semibold">{sent.ref}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Project type</dt><dd>{titleCase(sent.data.shootType)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Package</dt><dd>{t.pkg?.name}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Add-ons</dt><dd className="text-right">{t.chosen.map((a) => addOnLabel(a, a.qty)).join(', ') || 'None'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Location</dt><dd className="text-right">{sent.data.location}</dd></div>
          <div className="flex justify-between gap-4 border-t border-line pt-3 text-base font-semibold"><dt>Estimated total</dt><dd>{t.label}</dd></div>
        </dl>
        <Link to="/" className="btn-outline mt-8">Back to home</Link>
      </main>
    )
  }

  const submitLabel = isSubmitting ? 'Sending…' : 'Send booking request'

  return (
    <main className="mx-auto max-w-6xl px-4 pt-10 pb-16 sm:px-8 md:pt-14">
      <p className="eyebrow">Booking request</p>
      <h1 className="display mt-2 text-[clamp(2.75rem,6vw,5rem)]">Book your shoot</h1>
      <p className="mt-4 max-w-xl text-muted">Pick a package and a free date. I'll reply by email, usually within a day.</p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-10 grid items-start gap-12 lg:grid-cols-[1fr_22rem]">
        <div className="grid gap-12">
          <fieldset>
            <Legend n={1}>Package</Legend>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {packages.map((p) => (
                <label key={p.id} className="flex cursor-pointer flex-col rounded-2xl border-2 border-line bg-white p-4 transition hover:border-line-strong has-checked:border-rose has-focus-visible:ring-2 has-focus-visible:ring-rose">
                  <span className="flex items-start justify-between gap-3">
                    <span className="text-sm font-semibold text-muted">{p.name}</span>
                    <input type="radio" value={p.id} {...register('packageId')} className="mt-0.5 h-5 w-5 accent-rose" />
                  </span>
                  <span className="display mt-1 text-2xl">{formatPHP(p.price)}</span>
                  <span className="mt-1 text-sm">{p.photos} edited photos · {p.time} · {p.pax}</span>
                  {p.extras.length > 0 && <span className="mt-1 text-sm text-rose">+ {p.extras.join(', ')}</span>}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <Legend n={2}>
              Add-ons <span className="text-sm font-normal text-muted">(optional)</span>
            </Legend>
            <Controller
              control={control}
              name="addOns"
              render={({ field }) => {
                const setQty = (id: string, n: number, max = Infinity) => {
                  const next = { ...field.value }
                  if (n <= 0) delete next[id]
                  else next[id] = Math.min(n, max)
                  field.onChange(next)
                }
                return (
                  <div className="mt-4 grid gap-2">
                    {addOns.map((a) => {
                      const qty = field.value[a.id] ?? 0
                      return (
                        <div key={a.id} className="rounded-xl border border-line bg-white has-checked:border-rose">
                          <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3">
                            <input type="checkbox" className="h-5 w-5 accent-rose" checked={qty > 0} onChange={(e) => setQty(a.id, e.target.checked ? 1 : 0)} />
                            <span className="flex-1">{a.name}</span>
                            <span className="text-sm whitespace-nowrap text-muted">+{formatAddOnPrice(a)}</span>
                          </label>
                          {a.unit && qty > 0 && (
                            <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2">
                              <span className="text-sm text-muted">How many {a.unit === 'person' ? 'people' : `${a.unit}s`}?</span>
                              <div className="flex items-center gap-1">
                                <button type="button" aria-label={`One less ${a.unit}`} onClick={() => setQty(a.id, qty - 1)} className="grid h-10 w-10 place-items-center rounded-full border border-line-strong text-lg">−</button>
                                <span aria-live="polite" className="w-8 text-center font-semibold">{qty}</span>
                                <button type="button" aria-label={`One more ${a.unit}`} disabled={qty >= (a.maxQty ?? Infinity)} onClick={() => setQty(a.id, qty + 1, a.maxQty)} className="grid h-10 w-10 place-items-center rounded-full border border-line-strong text-lg disabled:opacity-40">+</button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )
              }}
            />
          </fieldset>

          <fieldset>
            <Legend n={3}>Date</Legend>
            <p className="mt-1 text-sm text-muted">I take one shoot per day. Crossed-out dates are taken. Add your preferred time of day in the notes.</p>
            <div className="mt-4 grid items-start gap-4 sm:grid-cols-[minmax(0,22rem)_1fr]">
              <Controller
                control={control}
                name="date"
                render={({ field }) => (
                  <Calendar
                    label="Preferred date"
                    month={month}
                    onMonthChange={setMonth}
                    min={min}
                    max={addDays(min, 365)}
                    value={field.value}
                    onSelect={field.onChange}
                    isDisabled={(d) => availability?.dates.has(d) ?? false}
                  />
                )}
              />
              <div aria-live="polite">
                {date ? (
                  <p className="rounded-xl bg-tint p-4">
                    <span className="block text-sm text-muted">Your date</span>
                    <strong className="text-lg">{formatDate(date)}</strong>
                  </p>
                ) : (
                  <p className="text-sm text-muted">{availability === null ? 'Checking availability…' : availability.error ? "Couldn't check availability right now. Pick a date and I'll confirm it." : 'Tap a date to choose it.'}</p>
                )}
                {err('date') && <p id="date-error" className="mt-2 text-sm text-red-700">{err('date')}</p>}
              </div>
            </div>
          </fieldset>

          <fieldset>
            <Legend n={4}>Your details</Legend>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Full name" id="name" error={err('name')}>
                <input id="name" autoComplete="name" className={inputCls} {...aria('name')} {...register('name')} />
              </Field>
              <Field label="Email" id="email" error={err('email')}>
                <input id="email" type="email" inputMode="email" autoComplete="email" className={inputCls} {...aria('email')} {...register('email')} />
              </Field>
              <Field label="Phone" id="phone" error={err('phone')}>
                <input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+63 9XX XXX XXXX" className={inputCls} {...aria('phone')} {...register('phone')} />
              </Field>
              <Field label="Project type" id="shootType" error={err('shootType')}>
                <select id="shootType" className={inputCls} {...aria('shootType')} {...register('shootType')}>
                  <option value="">Choose…</option>
                  {shootTypes.map((s) => (
                    <option key={s} value={s}>{titleCase(s)}</option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Shoot location" id="location" error={err('location')}>
                  <input id="location" placeholder="e.g. BGC, Taguig" className={inputCls} {...aria('location')} {...register('location')} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Notes" id="notes" hint="optional" error={err('notes')}>
                  <textarea id="notes" rows={4} placeholder="Preferred time of day, concept, references…" className={inputCls} {...aria('notes')} {...register('notes')} />
                </Field>
              </div>
              <label className="flex cursor-pointer items-start gap-3 sm:col-span-2">
                <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-rose" {...register('portfolioOptOut')} />
                <span>
                  Don't use my photos in your portfolio
                  <span className="block text-sm text-muted">By default I may share our work on my portfolio and social media (contract 2.5).</span>
                </span>
              </label>
            </div>
          </fieldset>

          {/* Honeypot: hidden from people and screen readers, filled by bots. */}
          <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        </div>

        <aside className="rounded-3xl border border-line bg-white p-6 lg:sticky lg:top-24">
          <h2 className="text-xl font-semibold">Summary</h2>
          <dl className="mt-4 grid gap-2 text-[0.95rem]">
            <div className="flex justify-between gap-4">
              <dt>{total.pkg?.name}</dt>
              <dd>{formatPHP(total.pkg?.price ?? 0)}</dd>
            </div>
            {total.chosen.map((a) => (
              <div key={a.id} className="flex justify-between gap-4 text-muted">
                <dt>{addOnLabel(a, a.qty)}</dt>
                <dd className="whitespace-nowrap">+{formatAddOnTotal(a, a.qty)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex items-baseline justify-between gap-4 border-t border-line pt-4" aria-live="polite">
            <span className="text-muted">Estimated total</span>
            <span className="display text-3xl">{total.label}</span>
          </div>
          {total.min !== total.max && <p className="mt-2 text-xs text-muted">The final price for video and design edits depends on the concept. I'll confirm it when I reply.</p>}

          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl bg-tint p-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-rose" aria-invalid={errors.agreeTerms ? true : undefined} {...register('agreeTerms')} />
            <span>
              I've read and agree to the{' '}
              <button type="button" className="font-semibold text-rose underline" onClick={() => setTermsOpen(true)}>
                terms
              </button>
              .
            </span>
          </label>
          {errors.agreeTerms && <p className="mt-1 text-sm text-red-700">{errors.agreeTerms.message}</p>}

          {sendError && (
            <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              {sendError}{' '}
              <a href={`mailto:${profile.email}`} className="underline">{profile.email}</a>
            </p>
          )}

          <button type="submit" disabled={isSubmitting} className="btn-primary mt-6 hidden w-full lg:flex">
            {submitLabel}
          </button>
          <p className="mt-3 text-sm text-muted">
            Nothing is charged now. If your date is free, I'll send payment details for the {formatPHP(depositAmount)} reservation deposit. Your booking is
            confirmed once it's received.
          </p>
        </aside>

        {/* Phones and tablets: total and send button pinned to the bottom of the screen. */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          {sendError && <p className="mb-2 text-sm text-red-800">Couldn't send. See the summary above for details.</p>}
          <div className="flex items-center gap-3">
            <p className="flex-1 text-sm leading-tight text-muted">
              Estimated total
              <br />
              <strong className="font-display text-xl text-plum">{total.label}</strong>
            </p>
            <button type="submit" disabled={isSubmitting} className="btn-primary">
              {isSubmitting ? 'Sending…' : 'Send request'}
            </button>
          </div>
        </div>
      </form>

      <TermsDialog open={termsOpen} onClose={() => setTermsOpen(false)} />
    </main>
  )
}

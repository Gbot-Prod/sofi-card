import { useState, type FormEvent } from 'react'
import type { AdminTestimonial } from '../../../shared/admin.ts'
import { api, errorText } from '../api'
import { useAdmin } from '../context'
import { Card, Field, inputCls, move, Reorder, Switch } from '../ui'

function ReviewForm({ review, onDone }: { review?: AdminTestimonial; onDone: () => void }) {
  const { reload, notify } = useAdmin()
  const [quote, setQuote] = useState(review?.quote ?? '')
  const [name, setName] = useState(review?.name ?? '')
  const [session, setSession] = useState(review?.session ?? '')
  const [permission, setPermission] = useState(review?.clientPermission ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!permission) return setError('Tick the box once the client has agreed to be quoted.')
    setBusy(true)
    setError(null)
    const body = { quote, name, session: session.trim() || null, clientPermission: true as const, active: review?.active ?? true }
    try {
      if (review) await api('PATCH', `/admin/testimonials/${review.id}`, body)
      else await api('POST', '/admin/testimonials', body)
      await reload()
      notify(review ? 'Review saved' : 'Review added')
      onDone()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <Card title={review ? 'Edit review' : 'Add a review'}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Quote" id="rv-quote">
          <textarea id="rv-quote" rows={4} required value={quote} onChange={(e) => setQuote(e.target.value)} className={inputCls} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client name" id="rv-name">
            <input id="rv-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Session" id="rv-session" hint="optional">
            <input id="rv-session" placeholder="e.g. Pre-debut" value={session} onChange={(e) => setSession(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-tint p-3">
          <input type="checkbox" checked={permission} onChange={(e) => setPermission(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none accent-rose" />
          <span className="text-sm">The client agreed to have this quote and their name shown on the site.</span>
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save review'}</button>
          <button type="button" onClick={onDone} className="btn-outline">Cancel</button>
        </div>
      </form>
    </Card>
  )
}

export default function ReviewsTab() {
  const { content, reload, notify } = useAdmin()
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const list = content.testimonials

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setError(null)
    try {
      await fn()
      await reload()
      notify(message)
    } catch (e) {
      setError(errorText(e))
    }
  }

  if (editing !== null) {
    return <ReviewForm key={editing} review={editing === 'new' ? undefined : list.find((r) => r.id === editing)} onDone={() => setEditing(null)} />
  }

  return (
    <div className="grid gap-5">
      <div className="flex items-end justify-between">
        <h1 className="display text-4xl">Reviews</h1>
        <button type="button" className="btn-primary min-h-11" onClick={() => setEditing('new')}>+ Add</button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {list.length === 0 ? (
        <Card>
          <p className="text-muted">No reviews yet. The Reviews section stays hidden on the site until you add one.</p>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {list.map((r, i) => (
            <li key={r.id}>
              <Card>
                <blockquote className="text-lg leading-snug">“{r.quote}”</blockquote>
                <p className="mt-2 text-sm text-muted">
                  {r.name}
                  {r.session && ` · ${r.session}`}
                </p>
                <div className="mt-3 border-t border-line pt-2">
                  <Switch label="Show on site" checked={r.active} onChange={(v) => void run(() => api('PATCH', `/admin/testimonials/${r.id}`, { active: v }), v ? 'Shown' : 'Hidden')} />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Reorder index={i} count={list.length} label="review" onMove={(a, b) => void run(() => api('PUT', '/admin/testimonials/order', { ids: move(list, a, b).map((x) => x.id) }), 'Order saved')} />
                  <button type="button" className="btn-outline ml-auto min-h-10 px-4" onClick={() => setEditing(r.id)}>Edit</button>
                  <button
                    type="button"
                    className="min-h-10 px-3 text-sm text-red-700"
                    onClick={() => confirm('Delete this review?') && void run(() => api('DELETE', `/admin/testimonials/${r.id}`), 'Review deleted')}
                  >
                    Delete
                  </button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import type { AdminFaq } from '../../../shared/admin.ts'
import type { ProcessStep, Settings } from '../../../shared/content.ts'
import Markdown from '../../components/Markdown'
import { api, errorText } from '../api'
import { useAdmin } from '../context'
import { Card, Chips, Field, inputCls, move, NumberInput, Reorder, SaveBar, Switch } from '../ui'

type BookingRules = Pick<Settings, 'depositAmount' | 'depositDueHours' | 'rescheduleNoticeHours' | 'freeReschedules' | 'paymentInstructions' | 'shootTypes'>

function BookingSettings() {
  const { content, reload, notify } = useAdmin()
  const initial: BookingRules = {
    depositAmount: content.settings.depositAmount,
    depositDueHours: content.settings.depositDueHours,
    rescheduleNoticeHours: content.settings.rescheduleNoticeHours,
    freeReschedules: content.settings.freeReschedules,
    paymentInstructions: content.settings.paymentInstructions,
    shootTypes: content.settings.shootTypes,
  }
  const [v, setV] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const changed = (Object.keys(v) as (keyof BookingRules)[]).filter((k) => JSON.stringify(v[k]) !== JSON.stringify(initial[k]))

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      for (const key of changed) await api('PUT', `/admin/settings/${key}`, { value: v[key] })
      await reload()
      notify('Settings saved')
    } catch (e) {
      setError(errorText(e))
    }
    setSaving(false)
  }

  const numField = (key: 'depositAmount' | 'depositDueHours' | 'rescheduleNoticeHours' | 'freeReschedules', label: string, hint?: string) => (
    <Field label={label} id={key} hint={hint}>
      <NumberInput id={key} value={String(v[key])} onChange={(e) => setV({ ...v, [key]: Number(e.target.value.replace(/\D/g, '') || 0) })} />
    </Field>
  )

  return (
    <>
      <Card title="Bookings & deposit">
        <div className="grid grid-cols-2 gap-4">
          {numField('depositAmount', 'Deposit (PHP)')}
          {numField('depositDueHours', 'Deposit due within', 'hours')}
          {numField('rescheduleNoticeHours', 'Reschedule notice', 'hours')}
          {numField('freeReschedules', 'Free reschedules')}
        </div>
        <div className="mt-4">
          <Field label="Payment instructions" id="payment" hint="Sent when you accept a booking">
            <textarea
              id="payment"
              rows={5}
              placeholder={'GCash: 09XX XXX XXXX (Sophia S.)\nMaya: …\nBank: …'}
              value={v.paymentInstructions}
              onChange={(e) => setV({ ...v, paymentInstructions: e.target.value })}
              className={inputCls}
            />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Shoot types" id="shoot-types" hint="Project type on the booking form">
            <Chips id="shoot-types" value={v.shootTypes} onChange={(shootTypes) => setV({ ...v, shootTypes })} placeholder="e.g. graduation" />
          </Field>
        </div>
      </Card>
      <SaveBar dirty={changed.length > 0} saving={saving} onSave={save} onReset={() => setV(initial)} error={error} />
    </>
  )
}

function ProcessEditor() {
  const { content, reload, notify } = useAdmin()
  const [steps, setSteps] = useState<ProcessStep[]>(content.settings.process)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = JSON.stringify(steps) !== JSON.stringify(content.settings.process)
  const set = (i: number, patch: Partial<ProcessStep>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)))

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await api('PUT', '/admin/settings/process', { value: steps.filter((s) => s.title.trim()) })
      await reload()
      notify('Steps saved')
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  return (
    <Card title="How a shoot works" action={<button type="button" className="text-sm font-semibold text-rose" onClick={() => setSteps([...steps, { title: '', body: '' }])}>+ Step</button>}>
      <ol className="grid gap-5">
        {steps.map((s, i) => (
          <li key={i} className="grid gap-2">
            <div className="flex items-center gap-2">
              <span className="display w-7 text-2xl text-rose">{i + 1}</span>
              <input aria-label={`Step ${i + 1} title`} value={s.title} onChange={(e) => set(i, { title: e.target.value })} className={`${inputCls} mt-0`} />
              <Reorder index={i} count={steps.length} label={`step ${i + 1}`} onMove={(a, b) => setSteps(move(steps, a, b))} />
            </div>
            <textarea aria-label={`Step ${i + 1} text`} rows={2} value={s.body} onChange={(e) => set(i, { body: e.target.value })} className={`${inputCls} mt-0`} />
            <button type="button" className="justify-self-start text-sm text-red-700" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>Remove step</button>
          </li>
        ))}
      </ol>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {dirty && (
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={save} disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save steps'}</button>
          <button type="button" onClick={() => setSteps(content.settings.process)} className="btn-outline">Undo</button>
        </div>
      )}
    </Card>
  )
}

function FaqEditor() {
  const { content, reload, notify } = useAdmin()
  const [editing, setEditing] = useState<AdminFaq | 'new' | null>(null)
  const [q, setQ] = useState('')
  const [a, setA] = useState('')
  const [error, setError] = useState<string | null>(null)
  const list = content.faq

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setError(null)
    try {
      await fn()
      await reload()
      notify(message)
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    }
  }

  const open = (item: AdminFaq | 'new') => {
    setEditing(item)
    setQ(item === 'new' ? '' : item.q)
    setA(item === 'new' ? '' : item.a)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const ok =
      editing === 'new'
        ? await run(() => api('POST', '/admin/faq', { q, a, active: true }), 'Question added')
        : await run(() => api('PATCH', `/admin/faq/${(editing as AdminFaq).id}`, { q, a }), 'Question saved')
    if (ok) setEditing(null)
  }

  return (
    <Card title="FAQ" action={<button type="button" className="text-sm font-semibold text-rose" onClick={() => open('new')}>+ Question</button>}>
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {editing && (
        <form onSubmit={submit} className="mb-5 grid gap-3 rounded-xl bg-tint p-4">
          <Field label="Question" id="faq-q">
            <input id="faq-q" required value={q} onChange={(e) => setQ(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Answer" id="faq-a">
            <textarea id="faq-a" required rows={3} value={a} onChange={(e) => setA(e.target.value)} className={inputCls} />
          </Field>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">Save</button>
            <button type="button" className="btn-outline" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}
      <ul className="divide-y divide-line">
        {list.map((f, i) => (
          <li key={f.id} className="py-3">
            <p className="font-medium">{f.q}</p>
            <p className="mt-1 line-clamp-2 text-sm text-muted">{f.a}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Reorder index={i} count={list.length} label="question" onMove={(x, y) => void run(() => api('PUT', '/admin/faq/order', { ids: move(list, x, y).map((v) => v.id) }), 'Order saved')} />
              <div className="min-w-40 flex-1">
                <Switch label="Show" checked={f.active} onChange={(v) => void run(() => api('PATCH', `/admin/faq/${f.id}`, { active: v }), v ? 'Shown' : 'Hidden')} />
              </div>
              <button type="button" className="btn-outline min-h-10 px-4" onClick={() => open(f)}>Edit</button>
              <button type="button" className="min-h-10 px-2 text-sm text-red-700" onClick={() => confirm('Delete this question?') && void run(() => api('DELETE', `/admin/faq/${f.id}`), 'Question deleted')}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function TermsEditor() {
  const { content, reload, notify } = useAdmin()
  const [body, setBody] = useState(content.terms.bodyMd)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = body.trim() !== content.terms.bodyMd.trim()

  const save = async () => {
    if (!confirm('This creates a new version of the terms. Existing bookings keep the version they agreed to.')) return
    setBusy(true)
    setError(null)
    try {
      await api('POST', '/admin/terms', { bodyMd: body })
      await reload()
      notify('New terms version saved')
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  return (
    <Card
      title={`Terms (version ${content.terms.version})`}
      action={
        <button type="button" className="text-sm font-semibold text-rose" onClick={() => setPreview(!preview)}>
          {preview ? 'Edit' : 'Preview'}
        </button>
      }
    >
      <p className="mb-3 text-sm text-muted">Use "## " for headings, "- " for bullet points and **bold**.</p>
      {preview ? (
        <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-line p-4">
          <Markdown source={body} />
        </div>
      ) : (
        <textarea aria-label="Terms" rows={18} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputCls} font-mono text-sm`} />
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {dirty && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={save} disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save as new version'}</button>
          <button type="button" onClick={() => setBody(content.terms.bodyMd)} className="btn-outline">Undo</button>
          <p className="w-full text-sm text-muted">Creates a new version. Existing bookings keep the old one.</p>
        </div>
      )}
    </Card>
  )
}

export default function SettingsTab({ onSignOut }: { onSignOut: () => void }) {
  const { email } = useAdmin()
  return (
    <div className="grid gap-5">
      <h1 className="display text-4xl">Settings</h1>
      <BookingSettings />
      <ProcessEditor />
      <FaqEditor />
      <TermsEditor />
      <Card title="Account">
        <p className="text-muted">Signed in as {email}</p>
        <div className="mt-4 flex gap-2">
          <a href="/" className="btn-outline">View site</a>
          <button type="button" onClick={onSignOut} className="btn-outline">Sign out</button>
        </div>
      </Card>
    </div>
  )
}

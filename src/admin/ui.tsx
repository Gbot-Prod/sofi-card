import { useState, type InputHTMLAttributes, type ReactNode } from 'react'

// Shared admin form pieces. 16px inputs stop iOS from zooming on focus.

export const inputCls =
  'mt-1.5 block min-h-12 w-full rounded-xl border border-line-strong bg-white px-3.5 py-2.5 text-base outline-none transition focus:border-rose focus:ring-2 focus:ring-rose/15 aria-[invalid=true]:border-red-700'

export function Field({ label, id, error, hint, children }: { label: string; id: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

export function Card({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Switch({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 flex-none rounded-full transition ${checked ? 'bg-rose' : 'bg-line-strong'}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </label>
  )
}

/** Editable list of short strings shown as removable chips. */
export function Chips({ id, value, onChange, placeholder }: { id: string; value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const v = draft.trim()
    if (v && !value.includes(v)) onChange([...value, v])
    setDraft('')
  }
  return (
    <div>
      {value.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {value.map((v) => (
            <li key={v} className="flex items-center gap-1 rounded-full bg-tint py-1 pr-1 pl-3 text-sm">
              {v}
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex gap-2">
        <input
          id={id}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          className={`${inputCls} mt-0`}
        />
        <button type="button" onClick={add} className="btn-outline min-h-12 flex-none px-4">
          Add
        </button>
      </div>
    </div>
  )
}

/** Up/down buttons for reordering a list item. */
export function Reorder({ index, count, onMove, label }: { index: number; count: number; onMove: (from: number, to: number) => void; label: string }) {
  const btn = 'grid h-10 w-10 place-items-center rounded-full border border-line-strong bg-white disabled:opacity-30'
  return (
    <div className="flex gap-1">
      <button type="button" className={btn} disabled={index === 0} aria-label={`Move ${label} up`} onClick={() => onMove(index, index - 1)}>
        ↑
      </button>
      <button type="button" className={btn} disabled={index === count - 1} aria-label={`Move ${label} down`} onClick={() => onMove(index, index + 1)}>
        ↓
      </button>
    </div>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** Floating "Unsaved changes / Save" bar, above the phone tab bar. */
export function SaveBar({ dirty, saving, onSave, onReset, error }: { dirty: boolean; saving: boolean; onSave: () => void; onReset?: () => void; error?: string | null }) {
  if (!dirty && !error) return null
  return (
    <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl rounded-2xl bg-plum p-3 pl-5 text-blush shadow-xl md:bottom-6">
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm" role="status">
          {error ? <span className="text-[#ffb3c8]">{error}</span> : 'Unsaved changes'}
        </p>
        {onReset && dirty && (
          <button type="button" onClick={onReset} className="min-h-11 rounded-full px-4 text-sm text-blush/80 hover:text-blush">
            Undo
          </button>
        )}
        {dirty && (
          <button type="button" onClick={onSave} disabled={saving} className="btn-primary min-h-11">
            {saving ? 'Saving…' : 'Save'}
          </button>
        )}
      </div>
    </div>
  )
}

export function NumberInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <input type="text" inputMode="numeric" pattern="[0-9]*" {...props} className={inputCls} />
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="status" className="fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-plum px-5 py-2.5 text-sm text-blush shadow-lg">
      {message}
    </p>
  )
}

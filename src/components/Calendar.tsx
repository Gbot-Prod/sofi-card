import { useEffect, useState, type ReactNode } from 'react'
import { addDays } from '../../shared/booking.ts'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`
const addMonths = (iso: string, n: number) => {
  const [y, m] = iso.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 10)
}
const monthEnd = (iso: string) => addDays(addMonths(monthStart(iso), 1), -1)
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()
const monthLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** Loads `/api/availability` for the visible month. */
// eslint-disable-next-line react-refresh/only-export-components
export function useUnavailable(month: string, refreshKey = 0) {
  const [state, setState] = useState<{ month: string; dates: Set<string>; error: boolean } | null>(null)
  useEffect(() => {
    let live = true
    fetch(`/api/availability?from=${monthStart(month)}&to=${monthEnd(month)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { unavailable: string[] }) => live && setState({ month, dates: new Set(j.unavailable), error: false }))
      .catch(() => live && setState({ month, dates: new Set(), error: true }))
    return () => {
      live = false
    }
  }, [month, refreshKey])
  return state?.month === month ? state : null
}

type Props = {
  /** First visible month (any date in it). */
  month: string
  onMonthChange: (month: string) => void
  value?: string
  onSelect?: (date: string) => void
  min: string
  max?: string
  isDisabled?: (date: string) => boolean
  /** Extra content inside a day cell (e.g. admin dots). */
  renderDay?: (date: string) => ReactNode
  dayClass?: (date: string) => string
  label: string
}

export default function Calendar({ month, onMonthChange, value, onSelect, min, max, isDisabled, renderDay, dayClass, label }: Props) {
  const first = monthStart(month)
  const days = Array.from({ length: Number(monthEnd(month).slice(8)) }, (_, i) => addDays(first, i))
  const blanks = weekday(first)
  const canPrev = first > monthStart(min)
  const canNext = !max || addMonths(first, 1) <= max
  const nav = 'grid h-11 w-11 place-items-center rounded-full border border-line-strong bg-white text-lg disabled:opacity-30'

  return (
    <div className="rounded-2xl border border-line bg-white p-3 sm:p-4" role="group" aria-label={label}>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={nav} disabled={!canPrev} aria-label="Previous month" onClick={() => onMonthChange(addMonths(first, -1))}>‹</button>
        <p className="font-semibold" aria-live="polite">{monthLabel(first)}</p>
        <button type="button" className={nav} disabled={!canNext} aria-label="Next month" onClick={() => onMonthChange(addMonths(first, 1))}>›</button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-muted" aria-hidden="true">
        {WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {days.map((d) => {
          const disabled = d < min || (max ? d > max : false) || (isDisabled?.(d) ?? false)
          const selected = d === value
          return (
            <button
              key={d}
              type="button"
              disabled={!onSelect || disabled}
              aria-pressed={selected}
              aria-label={new Date(`${d}T00:00:00Z`).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }) + (disabled ? ', unavailable' : '')}
              onClick={() => onSelect?.(d)}
              className={`relative flex aspect-square min-h-10 flex-col items-center justify-center rounded-xl text-sm transition ${
                selected ? 'bg-rose font-semibold text-white' : disabled ? 'text-muted/50 line-through decoration-muted/40' : 'hover:bg-tint'
              } ${dayClass?.(d) ?? ''}`}
            >
              {Number(d.slice(8))}
              {renderDay?.(d)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

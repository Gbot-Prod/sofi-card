import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { adminAddOnSchema, adminPackageSchema, type AdminAddOn, type AdminPackage } from '../../../shared/admin.ts'
import { formatAddOnPrice, formatPHP } from '../../../shared/format.ts'
import { api, errorText } from '../api'
import { useAdmin } from '../context'
import { Card, Chips, Field, inputCls, move, NumberInput, Reorder, SaveBar, Switch } from '../ui'

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || `item-${Date.now().toString(36)}`

/** Number fields come from text inputs; turn "" into undefined/null and digits into numbers. */
const num = (v: unknown) => (v === '' || v == null ? undefined : Number(String(v).replace(/[^\d.]/g, '')))

// ── Package editor ─────────────────────────────────────────────────────

const pkgForm = adminPackageSchema.extend({
  price: z.preprocess(num, z.number({ error: 'Enter a price' }).int().nonnegative()),
  hours: z.preprocess(num, z.number({ error: 'Enter the hours' }).positive()),
  photos: z.preprocess(num, z.number({ error: 'Enter a number' }).int().nonnegative()),
})

function PackageEditor({ pkg, isNew, onDone }: { pkg: AdminPackage; isNew: boolean; onDone: () => void }) {
  const { reload, notify } = useAdmin()
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof pkgForm>, unknown, AdminPackage>({ resolver: zodResolver(pkgForm), defaultValues: pkg })

  const save = handleSubmit(async (data) => {
    setError(null)
    try {
      if (isNew) await api('POST', '/admin/packages', { ...data, id: slugify(data.name) })
      else {
        const { id, ...rest } = data
        await api('PATCH', `/admin/packages/${id}`, rest)
      }
      await reload()
      notify(isNew ? 'Package added' : 'Package saved')
      onDone()
    } catch (e) {
      setError(errorText(e))
    }
  })

  const remove = async () => {
    if (!confirm(`Delete the ${pkg.name} package? To keep it for old bookings, switch off "Show on site" instead.`)) return
    try {
      await api('DELETE', `/admin/packages/${pkg.id}`)
      await reload()
      notify('Package deleted')
      onDone()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Card title={isNew ? 'New package' : `Edit ${pkg.name}`}>
      <form onSubmit={save} noValidate className="grid gap-4">
        <Field label="Name" id="pkg-name" error={errors.name?.message}>
          <input id="pkg-name" className={inputCls} {...register('name')} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Price (PHP)" id="pkg-price" error={errors.price?.message}>
            <NumberInput id="pkg-price" {...register('price')} />
          </Field>
          <Field label="Hours" id="pkg-hours" error={errors.hours?.message} hint="For the contract">
            <input id="pkg-hours" inputMode="decimal" className={inputCls} {...register('hours')} />
          </Field>
          <Field label="Length (shown)" id="pkg-time" error={errors.time?.message}>
            <input id="pkg-time" placeholder="2 hour shoot" className={inputCls} {...register('time')} />
          </Field>
          <Field label="Edited photos" id="pkg-photos" error={errors.photos?.message}>
            <NumberInput id="pkg-photos" {...register('photos')} />
          </Field>
        </div>
        <Field label="People" id="pkg-pax" error={errors.pax?.message}>
          <input id="pkg-pax" placeholder="1–2 people" className={inputCls} {...register('pax')} />
        </Field>
        <Controller
          control={control}
          name="extras"
          render={({ field }) => (
            <Field label="Extras" id="pkg-extras" hint="Beyond what every package includes">
              <Chips id="pkg-extras" value={field.value} onChange={field.onChange} placeholder="e.g. BTS clips included" />
            </Field>
          )}
        />
        <div className="divide-y divide-line">
          <Controller control={control} name="active" render={({ field }) => <Switch label="Show on site" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="highlight" render={({ field }) => <Switch label="Highlight" hint="Pink border and filled button" checked={field.value} onChange={field.onChange} />} />
        </div>
        <p className="rounded-xl bg-tint p-3 text-sm">Price changes don't affect existing bookings.</p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={isSubmitting} className="btn-primary">{isSubmitting ? 'Saving…' : 'Save package'}</button>
          <button type="button" onClick={onDone} className="btn-outline">Cancel</button>
          {!isNew && <button type="button" onClick={remove} className="ml-auto min-h-12 px-3 text-sm text-red-700">Delete</button>}
        </div>
      </form>
    </Card>
  )
}

// ── Add-on editor ──────────────────────────────────────────────────────

const addOnForm = z.object({
  id: z.string(),
  name: z.string().trim().min(1, 'Add a name'),
  price: z.preprocess(num, z.number({ error: 'Enter a price' }).int().nonnegative()),
  priceMax: z.preprocess((v) => num(v) ?? null, z.number().int().nonnegative().nullable()),
  unit: z.preprocess((v) => (typeof v === 'string' && v.trim() ? v.trim() : null), z.string().nullable()),
  maxQty: z.preprocess((v) => num(v) ?? null, z.number().int().positive().nullable()),
  active: z.boolean(),
})

function AddOnEditor({ addOn, isNew, onDone }: { addOn: AdminAddOn; isNew: boolean; onDone: () => void }) {
  const { reload, notify } = useAdmin()
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof addOnForm>, unknown, z.output<typeof addOnForm>>({
    resolver: zodResolver(addOnForm),
    defaultValues: { ...addOn, priceMax: addOn.priceMax ?? '', unit: addOn.unit ?? '', maxQty: addOn.maxQty ?? '' } as z.input<typeof addOnForm>,
  })

  const save = handleSubmit(async (data) => {
    setError(null)
    const checked = adminAddOnSchema.safeParse({ ...data, id: isNew ? slugify(data.name) : data.id })
    if (!checked.success) return setError(checked.error.issues[0].message)
    try {
      if (isNew) await api('POST', '/admin/add-ons', checked.data)
      else {
        const { id, ...rest } = checked.data
        await api('PATCH', `/admin/add-ons/${id}`, rest)
      }
      await reload()
      notify(isNew ? 'Add-on added' : 'Add-on saved')
      onDone()
    } catch (e) {
      setError(errorText(e))
    }
  })

  const remove = async () => {
    if (!confirm(`Delete "${addOn.name}"?`)) return
    try {
      await api('DELETE', `/admin/add-ons/${addOn.id}`)
      await reload()
      notify('Add-on deleted')
      onDone()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Card title={isNew ? 'New add-on' : 'Edit add-on'}>
      <form onSubmit={save} noValidate className="grid gap-4">
        <Field label="Name" id="ao-name" error={errors.name?.message}>
          <input id="ao-name" className={inputCls} {...register('name')} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Price (PHP)" id="ao-price" error={errors.price?.message}>
            <NumberInput id="ao-price" {...register('price')} />
          </Field>
          <Field label="Up to (PHP)" id="ao-max" hint="For a range" error={errors.priceMax?.message}>
            <NumberInput id="ao-max" {...register('priceMax')} />
          </Field>
          <Field label="Per" id="ao-unit" hint="e.g. photo, person">
            <input id="ao-unit" className={inputCls} {...register('unit')} />
          </Field>
          <Field label="Max quantity" id="ao-qty" error={errors.maxQty?.message}>
            <NumberInput id="ao-qty" {...register('maxQty')} />
          </Field>
        </div>
        <Controller control={control} name="active" render={({ field }) => <Switch label="Show on site" checked={field.value} onChange={field.onChange} />} />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={isSubmitting} className="btn-primary">{isSubmitting ? 'Saving…' : 'Save add-on'}</button>
          <button type="button" onClick={onDone} className="btn-outline">Cancel</button>
          {!isNew && <button type="button" onClick={remove} className="ml-auto min-h-12 px-3 text-sm text-red-700">Delete</button>}
        </div>
      </form>
    </Card>
  )
}

// ── Shared text (included in every package, terms note) ───────────────

function PackageText() {
  const { content, reload, notify } = useAdmin()
  const [included, setIncluded] = useState(content.settings.includedInAll)
  const [termsNote, setTermsNote] = useState(content.settings.termsNote)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = JSON.stringify(included) !== JSON.stringify(content.settings.includedInAll) || termsNote !== content.settings.termsNote

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await api('PUT', '/admin/settings/includedInAll', { value: included })
      await api('PUT', '/admin/settings/termsNote', { value: termsNote })
      await reload()
      notify('Saved')
    } catch (e) {
      setError(errorText(e))
    }
    setSaving(false)
  }

  return (
    <>
      <Card title="Included in every package">
        <Chips id="included" value={included} onChange={setIncluded} placeholder="e.g. 1-week turnaround" />
        <div className="mt-5">
          <Field label="Note under the packages" id="terms-note">
            <textarea id="terms-note" rows={2} value={termsNote} onChange={(e) => setTermsNote(e.target.value)} className={inputCls} />
          </Field>
        </div>
      </Card>
      <SaveBar dirty={dirty} saving={saving} onSave={save} onReset={() => { setIncluded(content.settings.includedInAll); setTermsNote(content.settings.termsNote) }} error={error} />
    </>
  )
}

// ── Tab ────────────────────────────────────────────────────────────────

const blankPackage: AdminPackage = { id: '', name: '', price: 0, time: '', hours: 1, photos: 0, pax: '', extras: [], highlight: false, active: true }
const blankAddOn: AdminAddOn = { id: '', name: '', price: 0, priceMax: null, unit: null, maxQty: null, active: true }

export default function PackagesTab() {
  const { content, reload, notify } = useAdmin()
  const [editing, setEditing] = useState<{ kind: 'package' | 'addOn'; id: string | null } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reorder = async (path: string, ids: string[]) => {
    try {
      await api('PUT', `/admin/${path}/order`, { ids })
      await reload()
      notify('Order saved')
    } catch (e) {
      setError(errorText(e))
    }
  }

  if (editing?.kind === 'package') {
    const pkg = content.packages.find((p) => p.id === editing.id)
    return <PackageEditor key={editing.id ?? 'new'} pkg={pkg ?? blankPackage} isNew={!pkg} onDone={() => setEditing(null)} />
  }
  if (editing?.kind === 'addOn') {
    const a = content.addOns.find((x) => x.id === editing.id)
    return <AddOnEditor key={editing.id ?? 'new'} addOn={a ?? blankAddOn} isNew={!a} onDone={() => setEditing(null)} />
  }

  return (
    <div className="grid gap-5">
      <h1 className="display text-4xl">Packages</h1>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <Card title="Packages" action={<button type="button" className="text-sm font-semibold text-rose" onClick={() => setEditing({ kind: 'package', id: null })}>+ New</button>}>
        <ul className="divide-y divide-line">
          {content.packages.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {p.name}
                  {p.highlight && <span className="ml-2 rounded-full bg-rose px-2 py-0.5 text-xs text-white">Highlight</span>}
                  {!p.active && <span className="ml-2 rounded-full bg-tint px-2 py-0.5 text-xs text-muted">Hidden</span>}
                </p>
                <p className="text-sm text-muted">{formatPHP(p.price)} · {p.time} · {p.photos} photos</p>
              </div>
              <Reorder index={i} count={content.packages.length} label={p.name} onMove={(a, b) => void reorder('packages', move(content.packages, a, b).map((x) => x.id))} />
              <button type="button" className="btn-outline min-h-10 px-4" onClick={() => setEditing({ kind: 'package', id: p.id })}>Edit</button>
            </li>
          ))}
        </ul>
      </Card>

      <PackageText />

      <Card title="Add-ons" action={<button type="button" className="text-sm font-semibold text-rose" onClick={() => setEditing({ kind: 'addOn', id: null })}>+ New</button>}>
        <ul className="divide-y divide-line">
          {content.addOns.map((a, i) => (
            <li key={a.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {a.name}
                  {!a.active && <span className="ml-2 rounded-full bg-tint px-2 py-0.5 text-xs text-muted">Hidden</span>}
                </p>
                <p className="text-sm text-muted">+{formatAddOnPrice({ ...a, priceMax: a.priceMax ?? undefined, unit: a.unit ?? undefined, maxQty: a.maxQty ?? undefined })}</p>
              </div>
              <Reorder index={i} count={content.addOns.length} label={a.name} onMove={(x, y) => void reorder('add-ons', move(content.addOns, x, y).map((v) => v.id))} />
              <button type="button" className="btn-outline min-h-10 px-4" onClick={() => setEditing({ kind: 'addOn', id: a.id })}>Edit</button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

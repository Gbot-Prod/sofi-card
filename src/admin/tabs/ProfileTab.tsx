import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { adminProfileSchema, adminSocialsSchema, BIO_MAX } from '../../../shared/admin.ts'
import { api, errorText } from '../api'
import { useAdmin } from '../context'
import { Card, Field, inputCls, SaveBar } from '../ui'

const formSchema = z.object({ profile: adminProfileSchema, socials: adminSocialsSchema })
type Form = z.infer<typeof formSchema>

export default function ProfileTab() {
  const { content, reload, notify } = useAdmin()
  const [saveError, setSaveError] = useState<string | null>(null)
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(formSchema),
    defaultValues: { profile: content.profile, socials: content.socials },
  })
  const socials = useFieldArray({ control, name: 'socials' })
  const bio = useWatch({ control, name: 'profile.bio' }) ?? ''

  const save = handleSubmit(async (data) => {
    setSaveError(null)
    try {
      await api('PUT', '/admin/profile', data.profile)
      await api('PUT', '/admin/socials', data.socials)
      await reload()
      reset(data)
      notify('Profile saved')
    } catch (e) {
      setSaveError(errorText(e))
    }
  })

  const p = errors.profile
  const text = (name: keyof Form['profile'], label: string, extra: Record<string, unknown> = {}) => (
    <Field label={label} id={name} error={p?.[name]?.message}>
      <input id={name} className={inputCls} aria-invalid={p?.[name] ? true : undefined} {...extra} {...register(`profile.${name}`)} />
    </Field>
  )

  return (
    <form onSubmit={save} noValidate className="grid gap-5">
      <div className="flex items-end justify-between gap-3">
        <h1 className="display text-4xl">Profile</h1>
        <Link to="../settings" className="text-sm text-muted underline-offset-4 hover:underline md:hidden">Settings</Link>
      </div>

      <Card title="About you">
        <div className="grid gap-4">
          {text('name', 'Name', { autoComplete: 'name' })}
          {text('brand', 'Brand')}
          {text('role', 'Role')}
          <Field label="Headline" id="headline" error={p?.headline?.message} hint="Wrap a word in *stars* to make it pink">
            <input id="headline" className={inputCls} {...register('profile.headline')} />
          </Field>
          <Field label="Bio" id="bio" error={p?.bio?.message} hint={<span className={bio.length > BIO_MAX ? 'text-red-700' : ''}>{bio.length}/{BIO_MAX}</span>}>
            <textarea id="bio" rows={4} className={inputCls} aria-invalid={p?.bio ? true : undefined} {...register('profile.bio')} />
          </Field>
          {text('specialties', 'Specialties')}
          {text('location', 'Location')}
        </div>
      </Card>

      <Card title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          {text('email', 'Email', { type: 'email', inputMode: 'email' })}
          {text('phone', 'Phone', { type: 'tel', inputMode: 'tel' })}
        </div>
      </Card>

      <Card
        title="Social links"
        action={
          <button type="button" className="text-sm font-semibold text-rose" onClick={() => socials.append({ name: '', url: 'https://' })}>
            + Add
          </button>
        }
      >
        <ul className="grid gap-4">
          {socials.fields.map((f, i) => (
            <li key={f.id} className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[10rem_1fr_auto]">
              <Field label="Name" id={`social-${i}-name`} error={errors.socials?.[i]?.name?.message}>
                <input id={`social-${i}-name`} placeholder="Instagram" className={inputCls} {...register(`socials.${i}.name`)} />
              </Field>
              <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
                <Field label="Link" id={`social-${i}-url`} error={errors.socials?.[i]?.url?.message}>
                  <input id={`social-${i}-url`} type="url" inputMode="url" className={inputCls} {...register(`socials.${i}.url`)} />
                </Field>
              </div>
              <button type="button" aria-label="Remove link" onClick={() => socials.remove(i)} className="col-start-2 row-start-1 grid h-12 w-12 place-items-center rounded-full border border-line-strong sm:col-start-auto sm:row-start-auto">
                ×
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <p className="text-sm text-muted">Hero and profile photos are picked in the Gallery tab.</p>

      <SaveBar dirty={isDirty} saving={isSubmitting} onSave={save} onReset={() => reset()} error={saveError} />
    </form>
  )
}

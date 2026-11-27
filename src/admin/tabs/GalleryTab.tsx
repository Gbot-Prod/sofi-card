import { useCallback, useEffect, useRef, useState } from 'react'
import type { AdminGallery, AdminPhoto } from '../../../shared/admin.ts'
import { api, errorText } from '../api'
import { useAdmin } from '../context'
import { Card, Field, inputCls, Switch } from '../ui'

type Upload = { name: string; progress: number; status: 'waiting' | 'uploading' | 'done' | 'error'; error?: string }

/** Uploads one file with progress events (fetch can't report upload progress). */
function uploadFile(file: File, categoryId: number, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const form = new FormData()
    form.set('file', file)
    form.set('categoryId', String(categoryId))
    form.set('alt', '')
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/admin/photos')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      let message = `Upload failed (${xhr.status})`
      try {
        message = JSON.parse(xhr.responseText).error ?? message
      } catch {
        // Not JSON.
      }
      reject(new Error(message))
    }
    xhr.onerror = () => reject(new Error('Network error. Check your connection and try again.'))
    xhr.send(form)
  })
}

function PhotoEditor({ photo, gallery, onClose, onChanged }: { photo: AdminPhoto; gallery: AdminGallery; onClose: () => void; onChanged: () => Promise<void> }) {
  const { notify, reload } = useAdmin()
  const [alt, setAlt] = useState(photo.alt)
  const [categoryId, setCategoryId] = useState(photo.categoryId)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const category = gallery.categories.find((c) => c.id === photo.categoryId)
  const isCover = category?.coverPhotoId === photo.id
  const isHero = gallery.heroPhotoId === photo.id
  const isAvatar = gallery.avatarPhotoId === photo.id

  const run = async (fn: () => Promise<unknown>, message: string, close = false) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await onChanged()
      await reload()
      notify(message)
      if (close) onClose()
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  return (
    <Card title="Edit photo" action={<button type="button" onClick={onClose} className="text-sm text-muted">Close</button>}>
      <img src={photo.src.md} alt={photo.alt} width={photo.width} height={photo.height} style={{ backgroundColor: photo.color }} className="max-h-[50vh] w-full rounded-xl object-contain" />
      <div className="mt-4 grid gap-4">
        <Field label="Category" id="ph-cat">
          <select id="ph-cat" value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} className={inputCls}>
            {gallery.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Description" id="ph-alt" hint="For screen readers and search">
          <textarea id="ph-alt" rows={2} value={alt} placeholder="e.g. Debutante in a pink gown at golden hour, BGC" onChange={(e) => setAlt(e.target.value)} className={inputCls} />
        </Field>
        {(alt !== photo.alt || categoryId !== photo.categoryId) && (
          <button type="button" disabled={busy} className="btn-primary justify-self-start" onClick={() => void run(() => api('PATCH', `/admin/photos/${photo.id}`, { alt, categoryId }), 'Photo saved')}>
            Save changes
          </button>
        )}
        <div className="divide-y divide-line">
          <Switch label="Show on site" checked={photo.active} onChange={(v) => void run(() => api('PATCH', `/admin/photos/${photo.id}`, { active: v }), v ? 'Shown' : 'Hidden')} />
          <Switch
            label={`Cover of ${category?.name ?? 'category'}`}
            checked={isCover}
            onChange={(v) => void run(() => api('PUT', `/admin/categories/${photo.categoryId}/cover`, { photoId: v ? photo.id : null }), v ? 'Cover set' : 'Cover removed')}
          />
          <Switch label="Use as hero photo" hint="The big arched photo on the home page" checked={isHero} onChange={(v) => void run(() => api('PUT', '/admin/profile/photos', { heroPhotoId: v ? photo.id : null }), v ? 'Hero photo set' : 'Hero photo removed')} />
          <Switch label="Use as profile photo" checked={isAvatar} onChange={(v) => void run(() => api('PUT', '/admin/profile/photos', { avatarPhotoId: v ? photo.id : null }), v ? 'Profile photo set' : 'Profile photo removed')} />
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button
          type="button"
          disabled={busy}
          className="justify-self-start py-2 text-sm text-red-700"
          onClick={() => confirm('Delete this photo for good? This can’t be undone.') && void run(() => api('DELETE', `/admin/photos/${photo.id}`), 'Photo deleted', true)}
        >
          Delete photo
        </button>
      </div>
    </Card>
  )
}

export default function GalleryTab() {
  const [gallery, setGallery] = useState<AdminGallery | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const { notify, reload: reloadContent } = useAdmin()

  const load = useCallback(async () => {
    try {
      const g = await api<AdminGallery>('GET', '/admin/photos')
      setGallery(g)
      setCategoryId((id) => id ?? g.categories[0]?.id ?? null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const startUploads = async (files: FileList | null) => {
    if (!files?.length || categoryId == null) return
    const list = [...files]
    setUploads(list.map((f) => ({ name: f.name, progress: 0, status: 'waiting' })))
    const set = (i: number, patch: Partial<Upload>) => setUploads((u) => u.map((x, j) => (j === i ? { ...x, ...patch } : x)))
    let ok = 0
    // One at a time: kinder to mobile data, and each failure is isolated.
    for (let i = 0; i < list.length; i++) {
      set(i, { status: 'uploading' })
      try {
        await uploadFile(list[i], categoryId, (progress) => set(i, { progress }))
        set(i, { status: 'done', progress: 100 })
        ok++
      } catch (e) {
        set(i, { status: 'error', error: errorText(e) })
      }
    }
    await load()
    await reloadContent()
    notify(`${ok} of ${list.length} uploaded`)
    if (fileInput.current) fileInput.current.value = ''
  }

  const addCategory = async () => {
    const name = prompt('New category name')?.trim()
    if (!name) return
    try {
      const cat = await api<{ id: number }>('POST', '/admin/categories', { name })
      await load()
      setCategoryId(cat.id)
    } catch (e) {
      setError(errorText(e))
    }
  }

  if (!gallery) return <p className="text-muted">{error ?? 'Loading…'}</p>

  const editingPhoto = gallery.photos.find((p) => p.id === editing)
  if (editingPhoto) return <PhotoEditor photo={editingPhoto} gallery={gallery} onClose={() => setEditing(null)} onChanged={load} />

  const shown = gallery.photos.filter((p) => p.categoryId === categoryId)
  const active = uploads.some((u) => u.status === 'uploading' || u.status === 'waiting')
  const done = uploads.filter((u) => u.status === 'done').length
  const chip = (on: boolean) => `min-h-11 flex-none rounded-full border px-4 text-sm ${on ? 'border-plum bg-plum text-blush' : 'border-line-strong bg-white'}`

  return (
    <div className="grid gap-5">
      <h1 className="display text-4xl">Gallery</h1>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {!gallery.storageReady && (
        <p className="rounded-xl bg-tint p-3 text-sm">Photo storage isn't connected yet, so uploads won't work. The S3_* settings need to be added on the server.</p>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Category">
        {gallery.categories.map((c) => (
          <button key={c.id} type="button" className={chip(c.id === categoryId)} aria-pressed={c.id === categoryId} onClick={() => setCategoryId(c.id)}>
            {c.name} <span className="opacity-60">{c.count}</span>
          </button>
        ))}
        <button type="button" className={chip(false)} onClick={addCategory}>+ New</button>
      </div>

      <label className={`btn-primary w-full cursor-pointer ${active || !gallery.storageReady ? 'pointer-events-none opacity-50' : ''}`}>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple className="sr-only" disabled={active || !gallery.storageReady} onChange={(e) => void startUploads(e.target.files)} />
        Upload photos to {gallery.categories.find((c) => c.id === categoryId)?.name ?? '…'}
      </label>

      {uploads.length > 0 && (
        <Card title={active ? `Uploading ${Math.min(done + 1, uploads.length)} of ${uploads.length}` : `Uploaded ${done} of ${uploads.length}`}>
          <ul className="grid gap-2 text-sm">
            {uploads.map((u, i) => (
              <li key={i}>
                <div className="flex justify-between gap-3">
                  <span className="truncate">{u.name}</span>
                  <span className={u.status === 'error' ? 'text-red-700' : 'text-muted'}>
                    {u.status === 'done' ? 'Done' : u.status === 'error' ? 'Failed' : u.status === 'waiting' ? 'Waiting' : `${u.progress}%`}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-tint">
                  <div className={`h-full ${u.status === 'error' ? 'bg-red-700' : 'bg-rose'}`} style={{ width: `${u.status === 'error' ? 100 : u.progress}%` }} />
                </div>
                {u.error && <p className="mt-1 text-red-700">{u.error}</p>}
              </li>
            ))}
          </ul>
          {!active && (
            <button type="button" className="mt-3 text-sm text-muted" onClick={() => setUploads([])}>
              Clear
            </button>
          )}
        </Card>
      )}

      {shown.length === 0 ? (
        <p className="text-muted">No photos in this category yet.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-1.5">
          {shown.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setEditing(p.id)} className="relative block aspect-square w-full overflow-hidden rounded-lg" style={{ backgroundColor: p.color }} aria-label={`Edit ${p.alt || 'photo'}`}>
                <img src={p.src.thumb} alt="" loading="lazy" className={`h-full w-full object-cover ${p.active ? '' : 'opacity-40'}`} />
                <span className="absolute top-1 left-1 flex gap-1">
                  {gallery.heroPhotoId === p.id && <span className="rounded-full bg-rose px-1.5 text-[0.65rem] text-white">Hero</span>}
                  {gallery.categories.some((c) => c.coverPhotoId === p.id) && <span className="rounded-full bg-plum px-1.5 text-[0.65rem] text-blush">Cover</span>}
                  {!p.active && <span className="rounded-full bg-white px-1.5 text-[0.65rem]">Hidden</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

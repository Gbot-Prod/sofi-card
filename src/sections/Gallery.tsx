import { useState } from 'react'
import Lightbox from '../components/Lightbox'
import { categories, photos } from '../data/gallery'

export default function Gallery() {
  const [filter, setFilter] = useState<string | null>(null)
  const [open, setOpen] = useState<number | null>(null)

  if (!photos.length) return null

  const shown = filter ? photos.filter((p) => p.category === filter) : photos
  const chip = (active: boolean) =>
    `min-h-11 flex-none rounded-full border px-5 text-sm transition ${active ? 'border-plum bg-plum text-blush' : 'border-line-strong bg-white hover:border-plum'}`

  return (
    <section id="work" className="mx-auto max-w-6xl px-4 py-16 sm:px-8 md:py-24">
      <p className="eyebrow">Portfolio</p>
      <h2 className="display mt-2 text-[clamp(2.5rem,5vw,4.5rem)]">Selected work</h2>

      {categories.length > 1 && (
        <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter by category">
          <button className={chip(filter === null)} aria-pressed={filter === null} onClick={() => setFilter(null)}>
            All
          </button>
          {categories.map((c) => (
            <button key={c} className={chip(filter === c)} aria-pressed={filter === c} onClick={() => setFilter(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      <ul className="mt-8 columns-2 gap-2 sm:gap-4 md:columns-3">
        {shown.map((p, i) => (
          <li key={p.src} className="mb-2 break-inside-avoid sm:mb-4">
            <button onClick={() => setOpen(i)} className="block w-full overflow-hidden rounded-lg bg-tone" aria-label={`Open ${p.alt}`}>
              <img src={p.src} alt={p.alt} loading="lazy" decoding="async" className="w-full transition duration-300 hover:scale-[1.03]" />
            </button>
          </li>
        ))}
      </ul>

      {open !== null && <Lightbox photos={shown} index={open} onChange={setOpen} onClose={() => setOpen(null)} />}
    </section>
  )
}

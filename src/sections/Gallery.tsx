import { useMemo, useState } from 'react'
import Lightbox, { type LightboxPhoto } from '../components/Lightbox'
import { photos as bundledPhotos } from '../data/gallery'
import { useContent } from '../lib/content'

type Item = LightboxPhoto & {
  key: string
  category: string
  thumb: string
  thumbSet?: string
  width?: number
  height?: number
}

/** Photos from the admin gallery, or the files in src/assets/portfolio until there are any. */
// eslint-disable-next-line react-refresh/only-export-components
export function useGalleryItems() {
  const { photos, categories } = useContent()
  return useMemo(() => {
    if (photos.length) {
      const name = new Map(categories.map((c) => [c.slug, c.name]))
      const items: Item[] = photos.map((p) => ({
        key: p.id,
        category: name.get(p.category) ?? p.category,
        alt: p.alt,
        color: p.color,
        width: p.width,
        height: p.height,
        thumb: p.src.thumb,
        thumbSet: `${p.src.thumb} 480w, ${p.src.md} 1280w`,
        src: p.src.lg,
        srcSet: `${p.src.md} 1280w, ${p.src.lg} 2048w`,
      }))
      return { items, categories: categories.map((c) => c.name) }
    }
    const items: Item[] = bundledPhotos.map((p) => ({ key: p.src, category: p.category, alt: p.alt, thumb: p.src, src: p.src }))
    return { items, categories: [...new Set(items.map((p) => p.category))] }
  }, [photos, categories])
}

export default function Gallery() {
  const { items, categories } = useGalleryItems()
  const [filter, setFilter] = useState<string | null>(null)
  const [open, setOpen] = useState<number | null>(null)

  if (!items.length) return null

  const shown = filter ? items.filter((p) => p.category === filter) : items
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
          <li key={p.key} className="mb-2 break-inside-avoid sm:mb-4">
            <button onClick={() => setOpen(i)} className="block w-full overflow-hidden rounded-lg bg-tone" style={{ backgroundColor: p.color }} aria-label={`Open ${p.alt}`}>
              <img
                src={p.thumb}
                srcSet={p.thumbSet}
                sizes="(min-width: 768px) 33vw, 50vw"
                width={p.width}
                height={p.height}
                alt={p.alt}
                loading="lazy"
                decoding="async"
                className="h-auto w-full transition duration-300 hover:scale-[1.03]"
              />
            </button>
          </li>
        ))}
      </ul>

      {open !== null && <Lightbox photos={shown} index={open} onChange={setOpen} onClose={() => setOpen(null)} />}
    </section>
  )
}

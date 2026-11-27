import { useEffect, useRef } from 'react'

/** `src` is the large image; `srcSet` lets the browser pick md on phones. */
export type LightboxPhoto = { src: string; srcSet?: string; alt: string; color?: string }

type Props = {
  photos: LightboxPhoto[]
  index: number
  onChange: (index: number) => void
  onClose: () => void
}

export default function Lightbox({ photos, index, onChange, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const photo = photos[index]
  const prev = () => onChange((index - 1 + photos.length) % photos.length)
  const next = () => onChange((index + 1) % photos.length)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      opener?.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'ArrowRight') next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const arrow = 'absolute top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-2xl text-white hover:bg-white/20'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${photos.length}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <img
        key={photo.src}
        src={photo.src}
        srcSet={photo.srcSet}
        sizes="100vw"
        alt={photo.alt}
        style={{ backgroundColor: photo.color }}
        className="max-h-[88svh] max-w-full rounded object-contain"
      />
      <button ref={closeRef} onClick={onClose} aria-label="Close" className="absolute top-4 right-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-2xl text-white hover:bg-white/20">
        ×
      </button>
      {photos.length > 1 && (
        <>
          <button onClick={prev} aria-label="Previous photo" className={`${arrow} left-3`}>‹</button>
          <button onClick={next} aria-label="Next photo" className={`${arrow} right-3`}>›</button>
        </>
      )}
      <p className="absolute bottom-4 text-sm text-white/70">
        {index + 1} / {photos.length}
      </p>
    </div>
  )
}

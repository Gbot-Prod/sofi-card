import { useContent } from '../lib/content'

export default function Testimonials() {
  const { testimonials } = useContent()
  if (!testimonials.length) return null

  return (
    <section id="testimonials" className="py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <p className="eyebrow">From clients</p>
        <h2 className="display mt-2 text-[clamp(2.5rem,5vw,4.5rem)]">Kind words</h2>
      </div>
      {/* Phones: swipeable row. Tablet and up: grid. */}
      <ul className="mx-auto mt-10 flex max-w-6xl snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 sm:px-8 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible lg:grid-cols-3">
        {testimonials.map((t) => (
          <li key={t.name} className="w-[82%] flex-none snap-center md:w-auto">
            <figure className="flex h-full flex-col gap-5 rounded-2xl border border-line bg-white p-6">
              <blockquote className="text-lg leading-snug">“{t.quote}”</blockquote>
              <figcaption className="mt-auto text-sm text-muted">
                <strong className="text-plum">{t.name}</strong>
                {t.session && <span> · {t.session}</span>}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  )
}

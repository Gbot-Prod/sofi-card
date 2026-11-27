import { useContent } from '../lib/content'

export default function FAQ() {
  const { faq } = useContent()
  return (
    <section id="faq" className="mx-auto grid max-w-6xl gap-8 border-t border-line px-4 py-16 sm:px-8 md:grid-cols-[1fr_2fr] md:gap-12 md:py-24">
      <div>
        <p className="eyebrow">FAQ</p>
        <h2 className="display mt-2 text-[clamp(2.5rem,5vw,4.5rem)]">Good to know</h2>
      </div>
      <div className="divide-y divide-line border-b border-line">
        {faq.map((item) => (
          <details key={item.q} className="group">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-medium [&::-webkit-details-marker]:hidden">
              {item.q}
              <span aria-hidden="true" className="text-2xl text-rose transition group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="max-w-xl pb-6 text-muted">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

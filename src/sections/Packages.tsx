import { Link } from 'react-router'
import { formatAddOnPrice, formatPHP } from '../../shared/format.ts'
import { useContent } from '../lib/content'

export default function Packages() {
  const { packages, addOns, includedInAll, shootTypes, termsNote } = useContent()
  return (
    <section id="packages" className="border-t border-line py-16 md:py-24">
      <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-4 sm:px-8">
        <div>
          <p className="eyebrow">Packages</p>
          <h2 className="display mt-2 text-[clamp(2.5rem,5vw,4.5rem)]">Pricing</h2>
        </div>
        <p className="max-w-sm text-muted">Outdoor shoots for {shootTypes.slice(0, -1).join(', ')} and {shootTypes.at(-1)}.</p>
      </div>

      <div className="mx-auto mt-6 max-w-6xl px-4 sm:px-8">
        <p className="text-sm font-semibold">Every package includes</p>
        <ul className="mt-2 flex flex-wrap gap-2 text-sm">
          {includedInAll.map((item) => (
            <li key={item} className="rounded-full bg-tint px-3 py-1">{item}</li>
          ))}
        </ul>
      </div>

      <p className="mx-auto mt-6 max-w-6xl px-4 text-sm text-muted sm:px-8 md:hidden">Swipe to compare →</p>

      {/* Phones: swipeable row. Tablet and up: grid. */}
      <ul className="mx-auto mt-4 flex max-w-6xl snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 sm:px-8 md:mt-10 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible">
        {packages.map((p) => {
          const featured = p.highlight
          return (
            <li
              key={p.id}
              className={`flex w-[82%] flex-none snap-center flex-col gap-3 rounded-2xl bg-white p-6 md:w-auto ${
                featured ? 'border-2 border-rose' : 'border border-line'
              }`}
            >
              <h3 className="text-[0.95rem] font-semibold text-muted">{p.name}</h3>
              <p className="display text-4xl">{formatPHP(p.price)}</p>
              <ul className="grid gap-1 text-[0.95rem]">
                <li>{p.time}</li>
                <li>{p.photos} edited photos</li>
                <li>{p.pax}</li>
                {p.extras.map((x) => (
                  <li key={x} className="font-semibold text-rose">{x}</li>
                ))}
              </ul>
              <Link to={`/book?package=${p.id}`} className={`${featured ? 'btn-primary' : 'btn-outline'} mt-auto`}>
                Book this
              </Link>
            </li>
          )
        })}
      </ul>

      <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-8">
        <div className="rounded-2xl bg-tint p-5 md:flex md:flex-wrap md:items-center md:gap-x-10 md:gap-y-2 md:bg-transparent md:p-0">
          <h3 className="font-semibold">Add-ons</h3>
          <ul className="mt-3 grid gap-2 text-[0.95rem] md:mt-0 md:flex md:flex-wrap md:gap-x-10">
            {addOns.map((a) => (
              <li key={a.id} className="flex justify-between gap-4 md:block">
                <span>{a.name}</span>
                <span className="text-muted md:ml-2">+{formatAddOnPrice(a)}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-4 text-sm text-muted">{termsNote}</p>
      </div>
    </section>
  )
}

import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import Hero from '../sections/Hero'
import Gallery from '../sections/Gallery'
import Packages from '../sections/Packages'
import Process from '../sections/Process'
import Testimonials from '../sections/Testimonials'
import FAQ from '../sections/FAQ'
import CallToAction from '../sections/CallToAction'
import { formatPHP } from '../../shared/format.ts'
import { useContent } from '../lib/content'

export default function Home() {
  const { packages } = useContent()
  const lowestPrice = Math.min(...packages.map((p) => p.price))
  const { hash } = useLocation()

  // Router navigation doesn't jump to #anchors on its own.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo({ top: 0 })
  }, [hash])

  return (
    <main>
      <Hero />
      <Gallery />
      <Packages />
      <Process />
      <Testimonials />
      <FAQ />
      <CallToAction />

      {/* Phones only: booking bar that stays at the bottom of the screen. */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-blush/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <p className="flex-1 text-sm leading-tight text-muted">
          Packages from
          <br />
          <strong className="text-base text-plum">{formatPHP(lowestPrice)}</strong>
        </p>
        <Link to="/book" className="btn-primary">
          Book a shoot
        </Link>
      </div>
    </main>
  )
}

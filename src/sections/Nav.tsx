import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useContent } from '../lib/content'
import { useGalleryItems } from './Gallery'

export default function Nav() {
  const { profile } = useContent()
  const hasWork = useGalleryItems().items.length > 0
  const links = [
    ...(hasWork ? [{ href: '/#work', label: 'Work' }] : []),
    { href: '/#packages', label: 'Packages' },
    { href: '/#process', label: 'Process' },
    { href: '/#faq', label: 'FAQ' },
    { href: '/#contact', label: 'Contact' },
  ]
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-blush/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <Link to="/" onClick={close} className="font-display text-xl font-extrabold tracking-tight lowercase">
          {profile.brand}
        </Link>

        <ul className="hidden items-center gap-7 text-[0.95rem] md:flex">
          {links.map((l) => (
            <li key={l.href}>
              <Link to={l.href} className="text-muted transition hover:text-plum">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <Link to="/book" className="btn-primary hidden min-h-11 sm:inline-flex">
            Book a shoot
          </Link>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="grid h-11 w-11 place-items-center rounded-full border border-line-strong bg-white md:hidden"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-line bg-white px-4 pt-2 pb-5 shadow-lg shadow-plum/5 md:hidden">
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <Link to={l.href} onClick={close} className="flex min-h-12 items-center text-lg">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/book" onClick={close} className="btn-primary mt-3 w-full">
            Book a shoot
          </Link>
        </div>
      )}
    </header>
  )
}

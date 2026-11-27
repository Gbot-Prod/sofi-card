import { useEffect } from 'react'
import { Link } from 'react-router'
import Markdown from '../components/Markdown'
import { useContent } from '../lib/content'

export default function Terms() {
  const { terms, profile } = useContent()

  useEffect(() => {
    document.title = `Terms & conditions · ${profile.brand}`
    window.scrollTo({ top: 0 })
    return () => {
      document.title = 'Sophenema · Sophia Sargado, Photographer in Taguig'
    }
  }, [profile.brand])

  return (
    <main className="mx-auto max-w-3xl px-4 pt-10 pb-16 sm:px-8 md:pt-14">
      <p className="eyebrow">Photoshoot contract</p>
      <h1 className="display mt-2 text-[clamp(2.75rem,6vw,5rem)]">Terms &amp; conditions</h1>
      <p className="mt-4 text-muted">
        These terms apply to every shoot with {profile.name}. Your package, total and date are filled in on the contract once your booking is accepted.
      </p>
      <div className="mt-10 rounded-3xl border border-line bg-white p-6 sm:p-10">
        <Markdown source={terms.bodyMd} />
      </div>
      <p className="mt-6 text-sm text-muted">Version {terms.version}</p>
      <Link to="/book" className="btn-primary mt-8">
        Book a shoot
      </Link>
    </main>
  )
}

import { Link } from 'react-router'
import SocialIcon from '../components/SocialIcon'
import { useContent } from '../lib/content'

export default function Footer() {
  const { profile, socials } = useContent()
  return (
    // Extra bottom padding on phones so the sticky booking bar never covers it.
    <footer id="contact" className="border-t border-line pb-24 md:pb-0">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-2xl font-extrabold lowercase">{profile.brand}</p>
          <p className="mt-2 text-muted">
            {profile.name} · {profile.role} · {profile.location}
          </p>
          <Link to="/book" className="btn-primary mt-6">
            Book a shoot
          </Link>
        </div>
        <div>
          <h2 className="eyebrow">Contact</h2>
          <ul className="mt-3 grid gap-1">
            <li>
              <a href={`mailto:${profile.email}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                {profile.email}
              </a>
            </li>
            <li>
              <a href={`tel:${profile.phone.replace(/\s/g, '')}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                {profile.phone}
              </a>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="eyebrow">Follow</h2>
          <ul className="mt-3 flex gap-3">
            {socials.map((s) => (
              <li key={s.name}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.name}
                  className="grid h-11 w-11 place-items-center rounded-full border border-line-strong bg-white transition hover:border-rose hover:bg-rose hover:text-white"
                >
                  <SocialIcon name={s.name} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="border-t border-line py-5 text-center text-xs text-muted">
        © {new Date().getFullYear()} {profile.name} ·{' '}
        <Link to="/terms" className="underline-offset-4 hover:text-plum hover:underline">
          Terms &amp; conditions
        </Link>
      </p>
    </footer>
  )
}

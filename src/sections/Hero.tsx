import { Link } from 'react-router'
import profileImage from '../assets/picture.jpg'
import { useContent } from '../lib/content'

export default function Hero() {
  const { profile, heroPhoto } = useContent()
  return (
    <section className="mx-auto grid max-w-6xl items-end gap-10 px-4 pt-10 pb-16 sm:px-8 md:grid-cols-[1.25fr_0.75fr] md:pt-20 md:pb-24">
      <div>
        <p className="eyebrow">
          {profile.specialties} · {profile.location}
        </p>
        <h1 className="display mt-6 text-[clamp(3.2rem,9vw,7.5rem)] leading-[0.88] tracking-[-0.045em]">
          {/* *word* in the headline is shown in the accent colour. */}
          {profile.headline.split(/\*([^*]+)\*/g).map((part, i) =>
            i % 2 ? <span key={i} className="text-rose">{part}</span> : part,
          )}
        </h1>
        <p className="mt-6 text-muted">
          <span className="font-semibold text-plum">{profile.name}</span> · {profile.role}
        </p>
        {profile.bio && <p className="mt-2 max-w-md text-muted">{profile.bio}</p>}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link to="/book" className="btn-primary">
            Check availability
          </Link>
          <Link to="/#packages" className="btn-outline">
            See packages
          </Link>
        </div>
      </div>
      <img
        src={heroPhoto?.src.md ?? profileImage}
        srcSet={heroPhoto ? `${heroPhoto.src.thumb} 480w, ${heroPhoto.src.md} 1280w` : undefined}
        sizes="(min-width: 768px) 24rem, 100vw"
        width={heroPhoto?.width}
        height={heroPhoto?.height}
        style={heroPhoto ? { backgroundColor: heroPhoto.color } : undefined}
        alt={heroPhoto?.alt || `${profile.name}, a freelance photographer based in ${profile.location}.`}
        className="aspect-[4/5] w-full rounded-t-full rounded-b-lg bg-tone object-cover md:max-w-sm md:justify-self-end"
        fetchPriority="high"
      />
    </section>
  )
}

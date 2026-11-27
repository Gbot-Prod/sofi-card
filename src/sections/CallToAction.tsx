import { Link } from 'react-router'

export default function CallToAction() {
  return (
    <section className="px-4 pb-16 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8 rounded-3xl bg-rose p-8 text-white sm:p-12 md:p-16">
        <h2 className="display max-w-2xl text-[clamp(2.2rem,5vw,4rem)]">Let’s make something you’ll actually want to post.</h2>
        <Link to="/book" className="btn-light">
          Book a shoot
        </Link>
      </div>
    </section>
  )
}

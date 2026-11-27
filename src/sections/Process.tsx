import { useContent } from '../lib/content'

export default function Process() {
  const { process } = useContent()
  return (
    <section id="process" className="bg-tint">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 md:py-24">
        <p className="eyebrow">How it works</p>
        <h2 className="display mt-2 text-[clamp(2.5rem,5vw,4.5rem)]">How a shoot works</h2>
        <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          {process.map((step, i) => (
            <li key={step.title} className="flex gap-4 sm:block sm:border-t sm:border-line-strong sm:pt-5">
              <span className="display w-8 flex-none text-2xl text-rose sm:text-3xl">0{i + 1}</span>
              <div>
                <h3 className="text-lg font-semibold sm:mt-2">{step.title}</h3>
                <p className="mt-1 text-[0.95rem] text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

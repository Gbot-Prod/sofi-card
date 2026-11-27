import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { ContractData } from '../../shared/bookings.ts'
import Markdown from '../components/Markdown'
import { formatDate } from '../lib/booking'
import { api, errorText } from './api'

const php = (n: number | null) => (n == null ? '' : `₱${n.toLocaleString('en-PH')}`)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Pre-filled contract, laid out like the PDF. Print → Save as PDF → send to the client. */
export default function ContractPage() {
  const { id = '' } = useParams()
  const [k, setK] = useState<ContractData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<ContractData>('GET', `/admin/bookings/${id}/contract`)
      .then((d) => {
        setK(d)
        document.title = `Contract ${d.ref} · ${d.clientName}`
      })
      .catch((e) => setError(errorText(e)))
  }, [id])

  if (error) return <p className="p-8 text-red-800">{error}</p>
  if (!k) return <p className="p-8 text-muted">Loading…</p>

  const heading = 'mt-8 text-sm font-bold tracking-wide text-rose uppercase'
  const cell = 'border border-plum/70 px-3 py-2 align-top'

  return (
    <div className="min-h-svh bg-blush print:bg-white">
      <style>{`@page { size: A4; margin: 16mm; } @media print { body { background: #fff; } }`}</style>
      <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-3 px-4 py-4 print:hidden">
        <Link to={`/admin/bookings/${id}`} className="text-sm text-muted">← Back to booking</Link>
        <button type="button" className="btn-primary" onClick={() => window.print()}>Print / Save as PDF</button>
      </div>

      <article className="mx-auto max-w-[210mm] bg-white px-[14mm] py-[16mm] text-[10.5pt] leading-relaxed text-plum shadow-sm print:max-w-none print:p-0 print:shadow-none">
        <h1 className="text-center text-xl font-bold">Sophenema Photography (Photoshoot Contract)</h1>

        <h2 className={heading}>1. Project summary</h2>
        <p className="mt-2 font-semibold text-muted">The following serves as the formal agreement for photography and creative direction services between the Photographer and the Client.</p>
        <dl className="mt-4 grid grid-cols-[10rem_1fr] gap-y-1 pl-6">
          <dt className="font-semibold">Project Type:</dt>
          <dd className="capitalize">{k.shootType.replace(/-/g, ' ')}</dd>
          <dt className="font-semibold">Total Investment:</dt>
          <dd>{php(k.agreedTotal)}</dd>
          <dt className="font-semibold">Package Inclusions:</dt>
          <dd>{k.packageName}</dd>
        </dl>
        <ul className="mt-2 list-disc pl-16 marker:text-rose">
          <li>{plural(k.packageHours, 'hour')} of creative direction and photography.</li>
          <li>{k.packagePhotos} color-graded, high-resolution digital photos.</li>
          <li>Art conceptualization, moodboard.</li>
          <li>Online Gallery Delivery (access for 5-6 months)</li>
        </ul>
        {k.addOns.length > 0 && (
          <>
            <p className="mt-3 pl-6 font-semibold">Add-ons:</p>
            <ul className="mt-1 list-disc pl-16 marker:text-rose">
              {k.addOns.map((a) => (
                <li key={a.id}>{a.unit ? `${a.name} × ${a.qty}` : a.name}</li>
              ))}
            </ul>
          </>
        )}

        <h2 className={heading}>2. Terms &amp; conditions</h2>
        <div className="mt-2 [&_h2]:mt-5 [&_h2]:text-[11pt] [&_li]:text-plum [&_p]:text-plum [&_ul]:text-plum">
          <Markdown source={k.terms.bodyMd} />
        </div>

        <section className="break-before-page">
          <h2 className={heading}>3. Client agreement &amp; contract</h2>
          <table className="mt-3 w-full border-collapse">
            <tbody>
              {[
                ['Photographer/ Artist:', k.photographer],
                ['Client Name:', k.clientName],
                ['Project Type:', k.shootType.replace(/-/g, ' ')],
                ['Shoot Location:', k.location],
                ['Shoot Date:', formatDate(k.date)],
                ['Agreed Total (PHP):', php(k.agreedTotal)],
              ].map(([label, value], i) => (
                <tr key={label} className={i % 2 === 0 ? 'bg-[#efefef]' : ''}>
                  <th className={`${cell} w-[42%] text-left font-semibold`}>{label}</th>
                  <td className={`${cell} capitalize`}>{value}</td>
                </tr>
              ))}
              <tr className="bg-[#ead1dc]">
                <th className={`${cell} text-left font-semibold`}>Remaining Balance (PHP):</th>
                <td className={cell}>
                  {php(k.balance)} <span className="text-xs text-muted">(after the {php(k.depositAmount)} deposit)</span>
                </td>
              </tr>
            </tbody>
          </table>

          <hr className="my-8 border-muted/40" />
          <p className="font-bold">Agreement:</p>
          <p className="mt-2 font-semibold text-muted">
            Thank you so much for taking the time to read through this. By signing below, we're both agreeing to these terms and committing to making something really
            special together. I'm so excited to create with you!
          </p>

          <div className="mt-12 grid gap-10">
            {[
              ['Photographer', k.photographer],
              ['Client', k.clientName],
            ].map(([who, name]) => (
              <div key={who} className="grid gap-4">
                <p className="font-semibold">{who} Signature: <span className="inline-block w-64 border-b border-plum align-bottom" /></p>
                <p className="font-semibold">{who} Printed Name: <span className="underline">{name}</span></p>
                <p className="font-semibold">Date: <span className="inline-block w-40 border-b border-plum align-bottom" /></p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-right text-xs text-muted">Ref {k.ref} · Terms version {k.terms.version}</p>
        </section>
      </article>
    </div>
  )
}

import { useEffect, useRef } from 'react'
import { useContent } from '../lib/content'
import Markdown from './Markdown'

/** The contract terms in a modal, so reading them doesn't lose the booking form. */
export default function TermsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { terms } = useContent()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="terms-title"
      className="m-auto max-h-[88svh] w-[min(42rem,calc(100vw-2rem))] rounded-3xl border border-line bg-blush p-0 text-plum backdrop:bg-plum/50"
    >
      <div className="sticky top-0 flex items-center justify-between border-b border-line bg-blush px-6 py-4">
        <h2 id="terms-title" className="text-xl font-semibold">Terms &amp; conditions</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full border border-line-strong bg-white text-xl">
          ×
        </button>
      </div>
      <div className="px-6 py-5">
        <Markdown source={terms.bodyMd} />
        <p className="mt-6 text-sm text-muted">Version {terms.version}</p>
      </div>
    </dialog>
  )
}

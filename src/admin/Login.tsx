import { useState, type FormEvent } from 'react'
import { api, errorText } from './api'
import { inputCls } from './ui'

export function AuthFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center bg-blush px-4 py-10">
      <div className="w-full max-w-sm">
        <p className="text-center font-display text-2xl font-extrabold lowercase">sophenema</p>
        <div className="mt-6 rounded-3xl border border-line bg-white p-7">
          <h1 className="display text-3xl">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  )
}

export default function Login() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setState('sending')
    setError(null)
    try {
      const r = await api<{ message: string }>('POST', '/auth/request', { email })
      setMessage(r.message)
      setState('sent')
    } catch (err) {
      setError(errorText(err))
      setState('idle')
    }
  }

  return (
    <AuthFrame title="Admin sign in">
      {state === 'sent' ? (
        <>
          <p className="mt-4 text-muted">{message}</p>
          <p className="mt-3 text-sm text-muted">Open the email on this device and tap the link. It expires in 15 minutes.</p>
          <button type="button" className="btn-outline mt-6 w-full" onClick={() => setState('idle')}>
            Use a different email
          </button>
        </>
      ) : (
        <form onSubmit={submit} className="mt-5">
          <p className="text-muted">We'll email you a one-time sign-in link. No password needed.</p>
          <label htmlFor="email" className="mt-5 block text-sm font-semibold">
            Email
          </label>
          <input id="email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={state === 'sending'} className="btn-primary mt-5 w-full">
            {state === 'sending' ? 'Sending…' : 'Email me a link'}
          </button>
        </form>
      )}
    </AuthFrame>
  )
}

import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { api, errorText } from './api'
import { AuthFrame } from './Login'

// The emailed link opens this page; signing in needs a tap (a POST), so link
// scanners in email apps can't use up the one-time token.
export default function Verify({ onSignedIn }: { onSignedIn: (email: string) => void }) {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(token ? null : 'This link is missing its token.')
  const navigate = useNavigate()

  const signIn = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api<{ email: string }>('POST', '/auth/verify', { token })
      onSignedIn(r.email)
      navigate('/admin/bookings', { replace: true })
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <AuthFrame title="Sign in">
      {error ? (
        <>
          <p role="alert" className="mt-4 text-red-800">{error}</p>
          <Link to="/admin/login" className="btn-primary mt-6 w-full">
            Send a new link
          </Link>
        </>
      ) : (
        <>
          <p className="mt-4 text-muted">Tap below to finish signing in on this device.</p>
          <button type="button" onClick={signIn} disabled={busy} className="btn-primary mt-6 w-full">
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </>
      )}
    </AuthFrame>
  )
}

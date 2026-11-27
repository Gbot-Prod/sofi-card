import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import type { AdminContent } from '../../shared/admin.ts'
import type { AdminBookingRow } from '../../shared/bookings.ts'
import { api, ApiError, errorText } from './api'
import { AdminContext } from './context'
import { Toast } from './ui'
import Login from './Login'
import Verify from './Verify'
import ProfileTab from './tabs/ProfileTab'
import PackagesTab from './tabs/PackagesTab'
import ReviewsTab from './tabs/ReviewsTab'
import SettingsTab from './tabs/SettingsTab'
import GalleryTab from './tabs/GalleryTab'
import BookingsTab from './tabs/BookingsTab'
import ContractPage from './ContractPage'

const tabs = [
  { to: 'bookings', label: 'Bookings', icon: 'M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z' },
  { to: 'profile', label: 'Profile', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0' },
  { to: 'packages', label: 'Packages', icon: 'M4 7l8-4 8 4-8 4-8-4zm0 5l8 4 8-4M4 17l8 4 8-4' },
  { to: 'gallery', label: 'Gallery', icon: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4' },
  { to: 'reviews', label: 'Reviews', icon: 'M7 8h10M7 12h6m-9 8l3-3h11a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v15z' },
]

function Shell({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [content, setContent] = useState<AdminContent | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const navigate = useNavigate()

  const [badge, setBadge] = useState(0)

  const reload = useCallback(async () => {
    try {
      setContent(await api<AdminContent>('GET', '/admin/content'))
      setError(null)
      // Bookings badge: new requests plus reschedule requests.
      api<AdminBookingRow[]>('GET', '/admin/bookings?status=pending,confirmed')
        .then((rows) => setBadge(rows.filter((r) => r.status === 'pending').length + rows.reduce((s, r) => s + r.pendingReschedules, 0)))
        .catch(() => {})
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) navigate('/admin/login', { replace: true })
      else setError(errorText(e))
    }
  }, [navigate])

  useEffect(() => {
    // Initial load; reload() sets state once the request finishes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload()
  }, [reload])

  const notify = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2500)
  }, [])

  const tabCls = ({ isActive }: { isActive: boolean }) =>
    `flex flex-1 flex-col items-center gap-0.5 py-2 text-[0.7rem] font-medium md:flex-row md:gap-3 md:rounded-xl md:px-3 md:py-2.5 md:text-[0.95rem] ${
      isActive ? 'text-rose md:bg-tint md:text-plum' : 'text-muted hover:text-plum'
    }`

  return (
    <div className="min-h-svh bg-blush md:grid md:grid-cols-[14rem_1fr]">
      <Toast message={toast} />
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-blush/95 px-4 backdrop-blur md:hidden">
        <p className="font-display text-lg font-extrabold lowercase">{content?.profile.brand ?? 'sophenema'} admin</p>
        <NavLink to="settings" className="grid h-11 w-11 place-items-center rounded-full border border-line-strong bg-white" aria-label="Settings">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 15a3 3 0 100-6 3 3 0 000 6z" />
            <path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
          </svg>
        </NavLink>
      </header>

      {/* Phones: bottom tab bar. Desktop: sidebar. */}
      <nav
        aria-label="Admin"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-svh md:border-t-0 md:border-r md:bg-blush md:p-4"
      >
        <p className="mb-6 hidden px-3 font-display text-xl font-extrabold lowercase md:block">{content?.profile.brand ?? 'sophenema'} admin</p>
        <ul className="flex md:flex-col md:gap-1">
          {tabs.map((t) => (
            <li key={t.to} className="flex flex-1 md:block">
              <NavLink to={t.to} className={tabCls}>
                <span className="relative">
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={t.icon} />
                  </svg>
                  {t.to === 'bookings' && badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 grid h-4 min-w-4 place-items-center rounded-full bg-rose px-1 text-[0.6rem] font-bold text-white" aria-label={`${badge} need attention`}>
                      {badge}
                    </span>
                  )}
                </span>
                {t.label}
              </NavLink>
            </li>
          ))}
          <li className="hidden md:block">
            <NavLink to="settings" className={tabCls}>
              <span aria-hidden="true" className="w-[22px] text-center">⚙</span>Settings
            </NavLink>
          </li>
        </ul>
        <div className="mt-8 hidden px-3 text-sm text-muted md:block">
          <p className="truncate">{email}</p>
          <a href="/" className="mt-3 block hover:text-plum">View site ↗</a>
          <button type="button" onClick={onSignOut} className="mt-2 hover:text-plum">Sign out</button>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-3xl px-4 pt-5 pb-40 md:px-8 md:pt-10">
        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {error} <button className="underline" onClick={() => void reload()}>Retry</button>
          </p>
        )}
        {!content ? (
          !error && <p className="text-muted">Loading…</p>
        ) : (
          <AdminContext.Provider value={{ email, content, reload, notify }}>
            <Routes>
              <Route path="bookings/*" element={<BookingsTab />} />
              <Route path="profile" element={<ProfileTab />} />
              <Route path="packages" element={<PackagesTab />} />
              <Route path="gallery" element={<GalleryTab />} />
              <Route path="reviews" element={<ReviewsTab />} />
              <Route path="settings" element={<SettingsTab onSignOut={onSignOut} />} />
              <Route path="*" element={<Navigate to="bookings" replace />} />
            </Routes>
          </AdminContext.Provider>
        )}
      </main>
    </div>
  )
}

export default function AdminApp() {
  const [email, setEmail] = useState<string | null | undefined>(undefined)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const isPublic = pathname.startsWith('/admin/login') || pathname.startsWith('/admin/verify')

  useEffect(() => {
    document.title = 'Admin · Sophenema'
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.append(robots)
    return () => robots.remove()
  }, [])

  useEffect(() => {
    if (isPublic) return
    let live = true
    api<{ email: string }>('GET', '/auth/me')
      .then((r) => live && setEmail(r.email))
      .catch(() => live && setEmail(null))
    return () => {
      live = false
    }
  }, [isPublic])

  const signOut = async () => {
    await api('POST', '/auth/logout', {}).catch(() => {})
    setEmail(null)
    navigate('/admin/login', { replace: true })
  }

  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="verify" element={<Verify onSignedIn={(e) => setEmail(e)} />} />
      <Route
        path="bookings/:id/contract"
        element={email === undefined ? <p className="p-8 text-muted">Loading…</p> : email === null ? <Navigate to="/admin/login" replace /> : <ContractPage />}
      />
      <Route
        path="*"
        element={
          email === undefined ? (
            <p className="p-8 text-muted">Loading…</p>
          ) : email === null ? (
            <Navigate to="/admin/login" replace />
          ) : (
            <Shell email={email} onSignOut={signOut} />
          )
        }
      />
    </Routes>
  )
}

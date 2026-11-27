import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import Nav from './sections/Nav'
import Footer from './sections/Footer'
import Home from './pages/Home'
import Book from './pages/Book'
import Terms from './pages/Terms'
import ManageBooking from './pages/ManageBooking'

// The admin is its own bundle; visitors never download it.
const AdminApp = lazy(() => import('./admin/AdminApp'))

function PublicSite() {
  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-plum focus:px-3 focus:py-2 focus:text-blush">
        Skip to content
      </a>
      <Nav />
      <div id="content">
        <Routes>
          <Route path="/book" element={<Book />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/booking/:ref" element={<ManageBooking />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </div>
      <Footer />
    </>
  )
}

function App() {
  return (
    <Routes>
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<p className="p-8 text-muted">Loading…</p>}>
            <AdminApp />
          </Suspense>
        }
      />
      <Route path="*" element={<PublicSite />} />
    </Routes>
  )
}

export default App

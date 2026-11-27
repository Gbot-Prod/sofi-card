import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { siteContentSchema, type SiteContent } from '../../shared/content.ts'
import { seedContent } from '../data/site'

const ContentContext = createContext<SiteContent>(seedContent)
const RefreshContext = createContext<() => Promise<SiteContent | null>>(async () => null)

async function fetchContent(signal?: AbortSignal) {
  const res = await fetch('/api/content', { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const parsed = siteContentSchema.safeParse(await res.json())
  if (!parsed.success) throw new Error('Unexpected /api/content shape')
  return parsed.data
}

/**
 * Renders straight away from the bundled seed, then swaps in the live content
 * from /api/content. If the API is down or returns something unexpected, the
 * seed stays.
 */
export function ContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<SiteContent>(seedContent)

  useEffect(() => {
    const ctrl = new AbortController()
    fetchContent(ctrl.signal)
      .then(setContent)
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) console.warn('Using bundled content; /api/content failed:', e)
      })
    return () => ctrl.abort()
  }, [])

  const refresh = useCallback(async () => {
    try {
      const next = await fetchContent()
      setContent(next)
      return next
    } catch {
      return null
    }
  }, [])

  return (
    <RefreshContext.Provider value={refresh}>
      <ContentContext.Provider value={content}>{children}</ContentContext.Provider>
    </RefreshContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useContent = () => useContext(ContentContext)
/** Refetches /api/content (e.g. after the terms changed). */
// eslint-disable-next-line react-refresh/only-export-components
export const useRefreshContent = () => useContext(RefreshContext)

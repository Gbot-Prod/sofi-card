import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { siteContentSchema, type SiteContent } from '../../shared/content.ts'
import { seedContent } from '../data/site'

const ContentContext = createContext<SiteContent>(seedContent)

/**
 * Renders straight away from the bundled seed, then swaps in the live content
 * from /api/content. If the API is down or returns something unexpected, the
 * seed stays.
 */
export function ContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<SiteContent>(seedContent)

  useEffect(() => {
    const ctrl = new AbortController()
    fetch('/api/content', { signal: ctrl.signal, headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((json) => {
        const parsed = siteContentSchema.safeParse(json)
        if (parsed.success) setContent(parsed.data)
        else console.warn('Ignoring /api/content: unexpected shape', parsed.error)
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) console.warn('Using bundled content; /api/content failed:', e)
      })
    return () => ctrl.abort()
  }, [])

  return <ContentContext.Provider value={content}>{children}</ContentContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useContent = () => useContext(ContentContext)

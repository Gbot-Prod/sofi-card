import { createContext, useContext } from 'react'
import type { AdminContent } from '../../shared/admin.ts'

export type AdminCtx = {
  email: string
  content: AdminContent
  /** Refetches /api/admin/content. */
  reload: () => Promise<void>
  /** Shows a short confirmation at the top of the screen. */
  notify: (message: string) => void
}

export const AdminContext = createContext<AdminCtx | null>(null)

export function useAdmin() {
  const ctx = useContext(AdminContext)
  if (!ctx) throw new Error('useAdmin outside AdminContext')
  return ctx
}

import { createContext, useContext } from 'react'
import type { DemoUser, UserRole } from '@/types/roles'

export interface RoleContextValue {
  role: UserRole
  user: DemoUser
  setRole: (role: UserRole) => void
}

export const RoleContext = createContext<RoleContextValue | null>(null)

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext)
  if (!ctx) {
    throw new Error('useRole must be used within a RoleProvider')
  }
  return ctx
}

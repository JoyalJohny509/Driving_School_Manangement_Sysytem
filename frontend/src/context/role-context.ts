import { createContext, useContext } from 'react'
import type { DemoUser, UserRole } from '@/types/roles'

export interface RoleContextValue {
  role: UserRole
  user: DemoUser
  isAuthenticated: boolean
  token: string | null
  setRole: (role: UserRole) => void
  loginAsRole: (role: UserRole) => void
  loginAsDemoRole: (role: UserRole) => void
  loginWithCredentials: (email: string, password: string) => Promise<void>
  logout: () => void
}

export const RoleContext = createContext<RoleContextValue | null>(null)

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext)
  if (!ctx) {
    throw new Error('useRole must be used within a RoleProvider')
  }
  return ctx
}

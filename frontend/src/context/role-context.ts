import { createContext, useContext } from 'react'
import type { DemoUser, UserRole } from '@/types/roles'

export interface SignupPayload {
  role: 'learner'
  full_name: string
  phone: string
  email?: string
  password: string
  guardian_name?: string
  guardian_phone?: string
}

export interface ActivatePayload {
  phone: string
  full_name: string
  email?: string
  password: string
}

export interface RoleContextValue {
  role: UserRole
  activeRole: UserRole
  roles: UserRole[]
  isAdmin: boolean
  user: DemoUser
  isAuthenticated: boolean
  token: string | null
  setRole: (role: UserRole) => void
  loginAsRole: (role: UserRole) => void
  loginAsDemoRole: (role: UserRole) => void
  loginWithCredentials: (identifier: string, password: string) => Promise<void>
  signup: (payload: SignupPayload) => Promise<void>
  activateAccount: (payload: ActivatePayload) => Promise<void>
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

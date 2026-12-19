import React, { createContext, useContext, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { clearAuthToken } from '@/lib/api/client'
import { ROLE_CONFIG, type DemoUser, type UserRole } from '@/types/roles'

interface RoleContextValue {
  role: UserRole
  user: DemoUser
  isAuthenticated: boolean
  setRole: (role: UserRole) => void
  loginAsRole: (role: UserRole) => void
  logout: () => void
}

const RoleContext = createContext<RoleContextValue | null>(null)
const ROLE_STORAGE_KEY = 'driveflow_active_role'
const AUTH_STORAGE_KEY = 'driveflow_authenticated'

function getInitialRole(): UserRole {
  const saved = localStorage.getItem(ROLE_STORAGE_KEY)
  if (saved && saved in ROLE_CONFIG) {
    return saved as UserRole
  }
  return 'office'
}

function getInitialAuth(): boolean {
  const saved = localStorage.getItem(AUTH_STORAGE_KEY)
  return saved !== 'false'
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>(getInitialRole)
  const [isAuthenticated, setIsAuthenticated] =
    useState<boolean>(getInitialAuth)
  const navigate = useNavigate()

  const setRole = (nextRole: UserRole) => {
    setRoleState(nextRole)
    setIsAuthenticated(true)
    localStorage.setItem(ROLE_STORAGE_KEY, nextRole)
    localStorage.setItem(AUTH_STORAGE_KEY, 'true')
    navigate(ROLE_CONFIG[nextRole].basePath)
  }

  const loginAsRole = (nextRole: UserRole) => {
    setRole(nextRole)
  }

  const logout = () => {
    clearAuthToken()
    setIsAuthenticated(false)
    localStorage.setItem(AUTH_STORAGE_KEY, 'false')
    navigate('/login')
  }

  return (
    <RoleContext.Provider
      value={{
        role,
        user: ROLE_CONFIG[role].user,
        isAuthenticated,
        setRole,
        loginAsRole,
        logout,
      }}
    >
      {children}
    </RoleContext.Provider>
  )
}

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext)
  if (!ctx) {
    throw new Error('useRole must be used within a RoleProvider')
  }
  return ctx
}

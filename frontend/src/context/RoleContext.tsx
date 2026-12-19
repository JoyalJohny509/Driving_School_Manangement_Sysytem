import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  apiRequest,
  clearAuthToken,
  getAuthToken,
  setAuthToken,
  USE_MOCKS,
} from '@/lib/api/client'
import { ROLE_CONFIG, type DemoUser, type UserRole } from '@/types/roles'
import { RoleContext, useRole } from './role-context'

interface LoginResponse {
  access_token: string
  token_type?: string
  user: {
    id: string
    full_name?: string
    name?: string
    email: string
    role: UserRole
    instructor_id?: string | null
    learner_id?: string | null
    shift_start?: string | null
    shift_end?: string | null
  }
}

const ROLE_STORAGE_KEY = 'driveflow_active_role'
const AUTH_FLAG_KEY = 'driveflow_authenticated'
const AUTH_USER_KEY = 'driveflow_auth_user'

function getInitialRole(): UserRole {
  const saved = localStorage.getItem(ROLE_STORAGE_KEY)
  if (saved && saved in ROLE_CONFIG) {
    return saved as UserRole
  }
  return 'office'
}

function getInitialUser(role: UserRole): DemoUser {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DemoUser
      if (parsed && parsed.role in ROLE_CONFIG) {
        return parsed
      }
    }
  } catch {
    // Fallback to role demo user
  }
  return ROLE_CONFIG[role].user
}

function getInitialAuth(): boolean {
  if (!USE_MOCKS) {
    return Boolean(getAuthToken())
  }
  return localStorage.getItem(AUTH_FLAG_KEY) === 'true'
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>(getInitialRole)
  const [user, setUser] = useState<DemoUser>(() => getInitialUser(getInitialRole()))
  const [token, setToken] = useState<string | null>(() => getAuthToken())
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(getInitialAuth)
  const navigate = useNavigate()

  const applySession = (
    nextRole: UserRole,
    nextUser: DemoUser,
    nextToken: string | null
  ) => {
    setRoleState(nextRole)
    setUser(nextUser)
    setToken(nextToken)
    setIsAuthenticated(true)
    localStorage.setItem(ROLE_STORAGE_KEY, nextRole)
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(nextUser))
    localStorage.setItem(AUTH_FLAG_KEY, 'true')
    if (nextToken) {
      setAuthToken(nextToken)
    } else {
      clearAuthToken()
    }
  }

  const setRole = (nextRole: UserRole) => {
    const nextUser = ROLE_CONFIG[nextRole].user
    applySession(nextRole, nextUser, USE_MOCKS ? null : token)
    navigate(ROLE_CONFIG[nextRole].basePath)
  }

  const loginAsDemoRole = (nextRole: UserRole) => {
    const nextUser = ROLE_CONFIG[nextRole].user
    applySession(nextRole, nextUser, null)
    navigate(ROLE_CONFIG[nextRole].basePath, { replace: true })
  }

  const loginAsRole = (nextRole: UserRole) => {
    loginAsDemoRole(nextRole)
  }

  const loginWithCredentials = async (email: string, password: string) => {
    if (USE_MOCKS) {
      const lower = email.toLowerCase()
      const matchedRole: UserRole = lower.includes('owner')
        ? 'owner'
        : lower.includes('instructor')
          ? 'instructor'
          : lower.includes('learner')
            ? 'learner'
            : lower.includes('parent')
              ? 'parent'
              : 'office'
      loginAsDemoRole(matchedRole)
      return
    }

    const res = await apiRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
    })

    const nextRole =
      res.user.role in ROLE_CONFIG ? res.user.role : ('office' as UserRole)
    const displayName = res.user.full_name || res.user.name || res.user.email
    const nextUser: DemoUser = {
      id: res.user.id,
      name: displayName,
      email: res.user.email,
      role: nextRole,
      avatarInitials: getInitials(displayName),
      subtitle: ROLE_CONFIG[nextRole].label,
      instructorId: res.user.instructor_id ?? null,
      learnerId: res.user.learner_id ?? null,
      shiftStart: res.user.shift_start ?? null,
      shiftEnd: res.user.shift_end ?? null,
    }
    applySession(nextRole, nextUser, res.access_token)
    navigate(ROLE_CONFIG[nextRole].basePath, { replace: true })
  }

  const logout = () => {
    clearAuthToken()
    setIsAuthenticated(false)
    setToken(null)
    localStorage.setItem(AUTH_FLAG_KEY, 'false')
    localStorage.removeItem(AUTH_USER_KEY)
    navigate('/login', { replace: true })
  }

  return (
    <RoleContext.Provider
      value={{
        role,
        user,
        isAuthenticated,
        token,
        setRole,
        loginAsRole,
        loginAsDemoRole,
        loginWithCredentials,
        logout,
      }}
    >
      {children}
    </RoleContext.Provider>
  )
}

export { useRole }

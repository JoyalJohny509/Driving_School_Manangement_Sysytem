import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiRequest, clearAuthToken, getAuthToken, setAuthToken, USE_MOCKS } from '@/lib/api/client'
import { queryClient } from '@/lib/query-client'
import { ROLE_CONFIG, type DemoUser, type UserRole } from '@/types/roles'
import { RoleContext, useRole, type ActivatePayload, type SignupPayload } from './role-context'

interface AuthResponse {
  access_token: string
  token_type?: string
  user: {
    id: string
    full_name?: string
    name?: string
    email?: string | null
    phone?: string | null
    role?: UserRole
    roles?: UserRole[]
    is_admin?: boolean
    instructor_id?: string | null
    learner_id?: string | null
    shift_start?: string | null
    shift_end?: string | null
    learner_profile?: { progress_code?: string | null } | null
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
    // fallback
  }
  return ROLE_CONFIG[role].user
}

function getInitialAuth(): boolean {
  return USE_MOCKS ? localStorage.getItem(AUTH_FLAG_KEY) === 'true' : Boolean(getAuthToken())
}

function getInitials(name: string): string {
  return name.split(' ').filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase()
}

function hydrateUserFromResponse(res: AuthResponse): { nextRole: UserRole; nextUser: DemoUser } {
  const rawRoles = Array.isArray(res.user.roles)
    ? res.user.roles.filter((r): r is UserRole => r in ROLE_CONFIG)
    : []
  const fallbackRole =
    res.user.role && res.user.role in ROLE_CONFIG ? res.user.role : ('learner' as UserRole)
  const roles: UserRole[] = rawRoles.length > 0 ? rawRoles : [fallbackRole]
  const isAdmin = Boolean(res.user.is_admin || roles.includes('owner'))
  const nextRole: UserRole = roles.includes('owner') ? 'owner' : roles[0]
  const displayName =
    res.user.full_name || res.user.name || res.user.email || res.user.phone || 'User'

  const nextUser: DemoUser = {
    id: res.user.id,
    name: displayName,
    email: res.user.email || '',
    phone: res.user.phone ?? null,
    role: nextRole,
    roles,
    isAdmin,
    avatarInitials: getInitials(displayName),
    subtitle: ROLE_CONFIG[nextRole].label,
    instructorId: res.user.instructor_id ?? null,
    learnerId: res.user.learner_id ?? null,
    progressCode: res.user.learner_profile?.progress_code ?? null,
    shiftStart: res.user.shift_start ?? null,
    shiftEnd: res.user.shift_end ?? null,
  }
  return { nextRole, nextUser }
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>(getInitialRole)
  const [user, setUser] = useState<DemoUser>(() => getInitialUser(getInitialRole()))
  const [token, setToken] = useState<string | null>(() => getAuthToken())
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(getInitialAuth)
  const navigate = useNavigate()

  const roles: UserRole[] = user.roles && user.roles.length > 0 ? user.roles : [role]
  const isAdmin = Boolean(user.isAdmin || roles.includes('owner'))

  const resetQueryCache = async () => {
    await queryClient.cancelQueries()
    queryClient.clear()
  }

  const applySession = (nextRole: UserRole, nextUser: DemoUser, nextToken: string | null) => {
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
    if (USE_MOCKS) {
      void resetQueryCache()
      applySession(nextRole, ROLE_CONFIG[nextRole].user, null)
      navigate(ROLE_CONFIG[nextRole].basePath)
      return
    }
    if (isAdmin || roles.includes(nextRole)) {
      applySession(nextRole, { ...user, role: nextRole }, token)
      navigate(ROLE_CONFIG[nextRole].basePath)
    }
  }

  const loginAsDemoRole = (nextRole: UserRole) => {
    void resetQueryCache()
    applySession(nextRole, ROLE_CONFIG[nextRole].user, null)
    navigate(ROLE_CONFIG[nextRole].basePath, { replace: true })
  }

  const loginWithCredentials = async (identifier: string, password: string) => {
    if (USE_MOCKS) {
      const lower = identifier.toLowerCase()
      const matchedRole: UserRole = lower.includes('owner')
        ? 'owner'
        : lower.includes('instructor')
          ? 'instructor'
          : lower.includes('learner')
            ? 'learner'
            : 'office'
      loginAsDemoRole(matchedRole)
      return
    }
    const res = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: { identifier, password },
    })
    await resetQueryCache()
    const { nextRole, nextUser } = hydrateUserFromResponse(res)
    applySession(nextRole, nextUser, res.access_token)
    navigate(ROLE_CONFIG[nextRole].basePath, { replace: true })
  }

  const signup = async (payload: SignupPayload) => {
    const res = await apiRequest<AuthResponse>('/auth/signup', { method: 'POST', body: payload })
    await resetQueryCache()
    const { nextRole, nextUser } = hydrateUserFromResponse(res)
    applySession(nextRole, nextUser, res.access_token)
    navigate(ROLE_CONFIG[nextRole].basePath, { replace: true })
  }

  const activateAccount = async (payload: ActivatePayload) => {
    const res = await apiRequest<AuthResponse>('/auth/activate', { method: 'POST', body: payload })
    await resetQueryCache()
    const { nextRole, nextUser } = hydrateUserFromResponse(res)
    applySession(nextRole, nextUser, res.access_token)
    navigate(ROLE_CONFIG[nextRole].basePath, { replace: true })
  }

  const logout = () => {
    void resetQueryCache()
    clearAuthToken()
    setIsAuthenticated(false)
    setToken(null)
    localStorage.setItem(AUTH_FLAG_KEY, 'false')
    localStorage.removeItem(AUTH_USER_KEY)
    localStorage.removeItem(ROLE_STORAGE_KEY)
    navigate('/login', { replace: true })
  }

  return (
    <RoleContext.Provider
      value={{
        role,
        activeRole: role,
        roles,
        isAdmin,
        user,
        isAuthenticated,
        token,
        setRole,
        loginAsRole: loginAsDemoRole,
        loginAsDemoRole,
        loginWithCredentials,
        signup,
        activateAccount,
        logout,
      }}
    >
      {children}
    </RoleContext.Provider>
  )
}

export { useRole }

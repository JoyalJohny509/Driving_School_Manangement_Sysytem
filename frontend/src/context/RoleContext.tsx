import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'
import { RoleContext } from './role-context'

const ROLE_STORAGE_KEY = 'driveflow_active_role'

function getInitialRole(): UserRole {
  const saved = localStorage.getItem(ROLE_STORAGE_KEY)
  if (saved && saved in ROLE_CONFIG) {
    return saved as UserRole
  }
  return 'office'
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>(getInitialRole)
  const navigate = useNavigate()

  const setRole = (nextRole: UserRole) => {
    setRoleState(nextRole)
    localStorage.setItem(ROLE_STORAGE_KEY, nextRole)
    navigate(ROLE_CONFIG[nextRole].basePath)
  }

  return (
    <RoleContext.Provider
      value={{
        role,
        user: ROLE_CONFIG[role].user,
        setRole,
      }}
    >
      {children}
    </RoleContext.Provider>
  )
}

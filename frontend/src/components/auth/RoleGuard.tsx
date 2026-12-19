import { Navigate, Outlet } from 'react-router-dom'
import { useRole } from '@/context/role-context'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

interface RoleGuardProps {
  allowedRoles: UserRole[]
}

export function RoleGuard({ allowedRoles }: RoleGuardProps) {
  const { role, isAuthenticated } = useRole()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (!allowedRoles.includes(role)) {
    return <Navigate to={ROLE_CONFIG[role].basePath} replace />
  }

  return <Outlet />
}


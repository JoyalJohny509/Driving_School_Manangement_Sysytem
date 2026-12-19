import { Navigate, Outlet } from 'react-router-dom'
import { useRole } from '@/context/role-context'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

interface RoleGuardProps {
  allowedRoles: UserRole[]
}

export function RoleGuard({ allowedRoles }: RoleGuardProps) {
  const { role, roles, isAdmin, isAuthenticated } = useRole()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }
  if (isAdmin || roles.includes('owner')) {
    return <Outlet />
  }
  if (!allowedRoles.includes(role) && !roles.some((r) => allowedRoles.includes(r))) {
    return <Navigate to={ROLE_CONFIG[role].basePath} replace />
  }
  return <Outlet />
}

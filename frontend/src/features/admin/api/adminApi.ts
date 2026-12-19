import { apiRequest } from '@/lib/api/client'
import type { UserRole } from '@/types/roles'

export interface AdminUserItem {
  id: string
  full_name: string
  phone: string
  email: string | null
  is_active: boolean
  has_password: boolean
  roles: UserRole[]
  is_admin: boolean
  created_at: string | null
  updated_at: string | null
}

export interface AdminUsersResponse {
  total: number
  limit: number
  offset: number
  items: AdminUserItem[]
}

export interface AdminCreateUserPayload {
  full_name: string
  phone: string
  email?: string | null
  password?: string | null
  roles: UserRole[]
  is_active?: boolean
  gender?: string | null
  shift_start?: string
  shift_end?: string
  hourly_rate?: number
}

export async function listAdminUsers(params?: { q?: string; role?: string; is_active?: boolean }): Promise<AdminUsersResponse> {
  return apiRequest<AdminUsersResponse>('/admin/users', { params })
}

export async function createAdminUser(payload: AdminCreateUserPayload) {
  return apiRequest<AdminUserItem>('/admin/users', { method: 'POST', body: payload })
}

export async function updateAdminUserRoles(userId: string, roles: UserRole[]) {
  return apiRequest<AdminUserItem>(`/admin/users/${userId}/roles`, { method: 'PATCH', body: { roles } })
}

export async function updateAdminUserStatus(userId: string, is_active: boolean) {
  return apiRequest<AdminUserItem>(`/admin/users/${userId}/status`, { method: 'PATCH', body: { is_active } })
}

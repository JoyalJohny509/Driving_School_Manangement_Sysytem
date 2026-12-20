import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Plus, Search, ShieldCheck, UserCog } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { createAdminUser, listAdminUsers, updateAdminUserRoles, updateAdminUserStatus, type AdminUserItem } from '@/features/admin/api/adminApi'
import { ApiError } from '@/lib/api/client'
import type { UserRole } from '@/types/roles'

const ALL_ROLES: UserRole[] = ['owner', 'office', 'instructor', 'learner']
const ROLE_BADGE_CLASS: Partial<Record<UserRole, string>> = {
  owner: 'bg-zinc-900 text-white border-zinc-900',
  office: 'bg-blue-50 text-blue-700 border-blue-200',
  instructor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  learner: 'bg-amber-50 text-amber-700 border-amber-200',
}

export function UsersRolesPage() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<string>('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(['instructor'])
  const [gender, setGender] = useState('female')
  const [shiftStart, setShiftStart] = useState('07:00')
  const [shiftEnd, setShiftEnd] = useState('19:00')
  const [hourlyRate, setHourlyRate] = useState('350')
  const [createError, setCreateError] = useState<string | null>(null)

  const usersQuery = useQuery({
    queryKey: ['admin-users', search, roleFilter],
    queryFn: () => listAdminUsers({ q: search.trim() || undefined, role: roleFilter || undefined }),
  })

  const createMutation = useMutation({
    mutationFn: createAdminUser,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-users'] })
      setDialogOpen(false)
      setFullName('')
      setPhone('')
      setEmail('')
      setPassword('')
      setSelectedRoles(['instructor'])
      setCreateError(null)
    },
    onError: (err) => setCreateError(err instanceof ApiError ? `${err.code}: ${err.message}` : 'Failed to create user.'),
  })

  const rolesMutation = useMutation({
    mutationFn: ({ userId, roles }: { userId: string; roles: UserRole[] }) => updateAdminUserRoles(userId, roles),
    onSuccess: () => { setActionError(null); qc.invalidateQueries({ queryKey: ['admin-users'] }) },
    onError: (err) => setActionError(err instanceof ApiError ? `${err.code}: ${err.message}` : 'Could not update roles.'),
  })

  const statusMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) => updateAdminUserStatus(userId, isActive),
    onSuccess: () => { setActionError(null); qc.invalidateQueries({ queryKey: ['admin-users'] }) },
    onError: (err) => setActionError(err instanceof ApiError ? `${err.code}: ${err.message}` : 'Could not update user status.'),
  })

  const toggleNewRole = (r: UserRole) => setSelectedRoles((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]))
  const toggleUserRole = (user: AdminUserItem, r: UserRole) => {
    const next = user.roles.includes(r) ? user.roles.filter((x) => x !== r) : [...user.roles, r]
    if (next.length === 0) { setActionError('At least one role must remain assigned.'); return }
    rolesMutation.mutate({ userId: user.id, roles: next })
  }

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    setCreateError(null)
    if (selectedRoles.length === 0) { setCreateError('Select at least one role.'); return }
    createMutation.mutate({
      full_name: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() || null,
      password: password.trim() || null,
      roles: selectedRoles,
      is_active: true,
      gender: selectedRoles.includes('instructor') ? gender : null,
      shift_start: selectedRoles.includes('instructor') ? shiftStart : undefined,
      shift_end: selectedRoles.includes('instructor') ? shiftEnd : undefined,
      hourly_rate: selectedRoles.includes('instructor') ? Number(hourlyRate) || 350 : undefined,
    })
  }

  const users = usersQuery.data?.items ?? []
  const pagination = usePagination(users, 10)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">Manage owner, office, instructor, and learner accounts from the central identity hub.</p>
        <Button onClick={() => setDialogOpen(true)}><Plus className="size-4" />New user</Button>
      </div>

      {actionError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserCog className="size-4" />
                User Directory
                <Badge variant="outline" className="tabular-nums">{usersQuery.data?.total ?? 0}</Badge>
              </CardTitle>
              <CardDescription>Click any role chip to assign or remove roles. Changes are logged to the audit trail.</CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search name, phone, email..." className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-2">
            <button type="button" onClick={() => setRoleFilter('')} className={`rounded-full border px-3 py-1 text-xs font-medium ${roleFilter === '' ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-border bg-card text-muted-foreground'}`}>All roles</button>
            {ALL_ROLES.map((r) => (
              <button key={r} type="button" onClick={() => setRoleFilter(r)} className={`rounded-full border px-3 py-1 text-xs font-medium capitalize ${roleFilter === r ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-border bg-card text-muted-foreground'}`}>{r}</button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {usersQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading users...</p>
          ) : usersQuery.isError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {usersQuery.error instanceof ApiError ? `${usersQuery.error.code}: ${usersQuery.error.message}` : 'Failed to load user directory.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Auth</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.paginatedItems.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <p className="flex items-center gap-1.5 font-medium">{u.full_name}{u.is_admin && <ShieldCheck className="size-3.5 text-zinc-900" />}</p>
                        <p className="text-xs text-muted-foreground">{u.email || 'Walk-in (no email)'}</p>
                      </TableCell>
                      <TableCell className="tabular-nums text-sm">{u.phone}</TableCell>
                      <TableCell><Badge variant={u.has_password ? 'success' : 'warning'}>{u.has_password ? 'Password Set' : 'Walk-in'}</Badge></TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {ALL_ROLES.map((r) => (
                            <button key={r} type="button" disabled={rolesMutation.isPending} onClick={() => toggleUserRole(u, r)} className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${u.roles.includes(r) ? ROLE_BADGE_CLASS[r] ?? '' : 'border-dashed border-border text-muted-foreground/60'}`}>{r}</button>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell><Badge variant={u.is_active ? 'success' : 'destructive'}>{u.is_active ? 'Active' : 'Disabled'}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ userId: u.id, isActive: !u.is_active })}>{u.is_active ? 'Disable' : 'Enable'}</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                page={pagination.page}
                pageSize={pagination.pageSize}
                totalItems={pagination.totalItems}
                totalPages={pagination.totalPages}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create user account</DialogTitle>
            <DialogDescription>Assign one or more roles. Learner and Instructor profile rows are created automatically.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="admin-name">Full name</Label><Input id="admin-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="admin-phone">Phone (10 digits)</Label><Input id="admin-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="admin-email">Email (optional)</Label><Input id="admin-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="admin-password">Password (optional)</Label><Input id="admin-password" type="password" placeholder="Leave blank for walk-in" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            </div>
            <div className="space-y-1.5">
              <Label>Roles</Label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_ROLES.map((r) => (
                  <button key={r} type="button" onClick={() => toggleNewRole(r)} className={`rounded-full border px-3 py-1 text-xs font-medium capitalize ${selectedRoles.includes(r) ? ROLE_BADGE_CLASS[r] ?? '' : 'border-border bg-card text-muted-foreground'}`}>{r}</button>
                ))}
              </div>
            </div>
            {selectedRoles.includes('instructor') && (
              <div className="grid gap-3 rounded-lg border bg-muted/40 p-3 sm:grid-cols-4">
                <div className="space-y-1"><Label className="text-xs">Gender</Label><Input value={gender} onChange={(e) => setGender(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Shift Start</Label><Input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Shift End</Label><Input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Rate (₹/hr)</Label><Input type="number" min="0" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} /></div>
              </div>
            )}
            {createError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? 'Creating...' : 'Create user'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

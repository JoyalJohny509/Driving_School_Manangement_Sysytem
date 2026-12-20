import { useMemo, useState } from 'react'
import { Edit, Plus, Search, UserCheck, UserX } from 'lucide-react'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ApiError } from '@/lib/api/client'
import { InstructorFormDialog } from '../components/InstructorFormDialog'
import {
  useInstructors,
  useScheduledLessons,
  useToggleInstructorAbsence,
  useUpdateInstructorStatus,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import type {
  Instructor,
  InstructorSpecialization,
  InstructorStatus,
} from '../types'

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
  new Date()
)

function formatMutationError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return `HTTP ${err.status} (${err.code}): ${err.message}`
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export function InstructorsPage() {
  const { data: instructors, isLoading, isError, error, refetch } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
  const { data: lessons = [] } = useScheduledLessons()
  const updateStatus = useUpdateInstructorStatus()
  const toggleAbsence = useToggleInstructorAbsence()

  const [search, setSearch] = useState('')
  const [specFilter, setSpecFilter] = useState<InstructorSpecialization | 'all'>(
    'all'
  )
  const [statusFilter, setStatusFilter] = useState<InstructorStatus | 'all'>(
    'all'
  )
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Instructor | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<Instructor | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    if (!instructors) return []
    const q = search.trim().toLowerCase()
    return instructors.filter((inst) => {
      const matchesSearch =
        !q ||
        inst.name.toLowerCase().includes(q) ||
        inst.phone.toLowerCase().includes(q) ||
        inst.email.toLowerCase().includes(q)
      const matchesSpec =
        specFilter === 'all' || inst.specialization === specFilter
      const matchesStatus =
        statusFilter === 'all' || inst.status === statusFilter
      return matchesSearch && matchesSpec && matchesStatus
    })
  }, [instructors, search, specFilter, statusFilter])

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !instructors) {
    return (
      <ErrorState
        title="Unable to load instructors"
        message="Could not fetch instructor roster. Please retry."
        error={error}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Instructor Management
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage driving instructors, temporary absences (sick days), and
            account activation independently.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="size-4" />
          Add Instructor
        </Button>
      </div>

      {actionError && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
          {actionError}
        </div>
      )}

      {/* Filters */}
      <Card className="py-4">
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email..."
              className="pl-9"
            />
          </div>

          <Select
            value={specFilter}
            onChange={(e) =>
              setSpecFilter(e.target.value as InstructorSpecialization | 'all')
            }
            aria-label="Filter by specialization"
          >
            <option value="all">All Specializations</option>
            <option value="car">Car</option>
            <option value="scooter">Two-Wheeler / Scooter</option>
            <option value="both">Both</option>
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as InstructorStatus | 'all')
            }
            aria-label="Filter by instructor status"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title="No instructors found"
          description="Adjust your filters or add a new instructor."
        />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Instructor</TableHead>
                <TableHead>Specialization</TableHead>
                <TableHead>Assigned Vehicle</TableHead>
                <TableHead>Availability</TableHead>
                <TableHead>Today&apos;s Lessons</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((inst) => {
                const vehicle = vehicles.find(
                  (v) => v.id === inst.assignedVehicleId
                )
                const todayCount = lessons.filter(
                  (l) =>
                    l.instructorId === inst.id &&
                    l.date === TODAY &&
                    l.status !== 'cancelled'
                ).length

                const isInactive = inst.status === 'inactive'
                const isAbsent = !isInactive && inst.isAbsent
                const statusBadgeVariant = isInactive
                  ? 'secondary'
                  : isAbsent
                    ? 'warning'
                    : 'success'
                const statusLabel = isInactive
                  ? 'Inactive'
                  : isAbsent
                    ? 'Absent'
                    : 'Active'

                return (
                  <TableRow key={inst.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{inst.name}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {inst.phone}
                          {inst.email ? ` · ${inst.email}` : ''}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {inst.specialization === 'both'
                          ? 'Car & Scooter'
                          : inst.specialization}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {vehicle ? (
                        <div>
                          <p className="font-mono font-medium">
                            {vehicle.registrationNumber}
                          </p>
                          <p className="text-muted-foreground">
                            {vehicle.model}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <p className="tabular-nums">
                        {inst.availableFrom} – {inst.availableTo}
                      </p>
                      <p className="capitalize text-muted-foreground">
                        {inst.shift.replace('_', ' ')} shift · {inst.gender}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="tabular-nums">
                        {todayCount} today
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusBadgeVariant}>{statusLabel}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {!isInactive && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={toggleAbsence.isPending}
                            onClick={() => {
                              setActionError(null)
                              toggleAbsence.mutate(
                                {
                                  instructorId: inst.id,
                                  isAbsent: !inst.isAbsent,
                                },
                                {
                                  onError: (err) =>
                                    setActionError(
                                      formatMutationError(
                                        err,
                                        'Unable to update instructor availability.'
                                      )
                                    ),
                                }
                              )
                            }}
                          >
                            {isAbsent ? 'Mark Present' : 'Mark Absent'}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditing(inst)
                            setDialogOpen(true)
                          }}
                        >
                          <Edit className="size-3.5" />
                          Edit
                        </Button>
                        {isInactive ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={updateStatus.isPending}
                            onClick={() => {
                              setActionError(null)
                              updateStatus.mutate(
                                {
                                  instructorId: inst.id,
                                  status: 'active',
                                },
                                {
                                  onError: (err) =>
                                    setActionError(
                                      formatMutationError(
                                        err,
                                        'Unable to reactivate instructor.'
                                      )
                                    ),
                                }
                              )
                            }}
                          >
                            <UserCheck className="size-3.5" />
                            Reactivate
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setDeactivateTarget(inst)}
                          >
                            <UserX className="size-3.5" />
                            Deactivate
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <InstructorFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingInstructor={editing}
      />

      {/* Deactivate Confirmation Dialog */}
      <Dialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Deactivate Instructor Account?</DialogTitle>
            <DialogDescription>
              {deactivateTarget
                ? `Deactivating ${deactivateTarget.name} disables login access and removes them from future scheduling. For a temporary sick day, use "Mark Absent" instead.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeactivateTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={updateStatus.isPending}
              onClick={() => {
                if (!deactivateTarget) return
                setActionError(null)
                updateStatus.mutate(
                  {
                    instructorId: deactivateTarget.id,
                    status: 'inactive',
                  },
                  {
                    onSuccess: () => setDeactivateTarget(null),
                    onError: (err) => {
                      setActionError(
                        formatMutationError(
                          err,
                          'Unable to deactivate instructor.'
                        )
                      )
                      setDeactivateTarget(null)
                    },
                  }
                )
              }}
            >
              Confirm Deactivate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

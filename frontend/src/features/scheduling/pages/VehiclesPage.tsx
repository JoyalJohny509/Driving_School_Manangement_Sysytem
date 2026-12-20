import { lazy, Suspense, useMemo, useState } from 'react'
import { AlertTriangle, Car, CheckCircle2, Search, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { XRayStatus, XRayTab } from '@/components/three/VehicleXRay3D'
import { Skeleton } from '@/components/ui/skeleton'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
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
import { StatCard } from '@/features/office/components/StatCard'
import {
  useSaveLesson,
  useScheduledLessons,
  useUpdateVehicle,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import type { FleetVehicle, FleetVehicleType, VehicleStatus } from '../types'

const VehicleXRay3D = lazy(
  () => import('@/components/three/VehicleXRay3D')
)

function mapVehicleStatusTo3D(status: VehicleStatus): XRayStatus {
  if (status === 'available') return 'available'
  if (status === 'in_use') return 'in_lesson'
  return 'breakdown'
}

function getExpiryVariant(dateStr: string): 'success' | 'warning' | 'destructive' {
  if (!dateStr) return 'warning'
  const diffDays = Math.ceil(
    (new Date(`${dateStr}T00:00:00+05:30`).getTime() - Date.now()) /
      (1000 * 60 * 60 * 24)
  )
  if (diffDays <= 7) return 'destructive'
  if (diffDays <= 30) return 'warning'
  return 'success'
}

export function VehiclesPage() {
  const { data: vehicles, isLoading, isError, refetch } = useVehicles()
  const { data: lessons = [] } = useScheduledLessons()
  const updateVehicle = useUpdateVehicle()
  const saveLesson = useSaveLesson()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<FleetVehicleType | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<VehicleStatus | 'all'>('all')
  const [inspectedId, setInspectedId] = useState<string | null>(null)
  const [xrayTab, setXrayTab] = useState<XRayTab>('documents')
  const [breakdownVehicle, setBreakdownVehicle] = useState<FleetVehicle | null>(
    null
  )
  const [reassignMsg, setReassignMsg] = useState<string | null>(null)
  const [isReassigning, setIsReassigning] = useState(false)

  const todayIso = new Date().toISOString().split('T')[0]
  const affectedTodayLessons = useMemo(() => {
    if (!breakdownVehicle) return []
    return lessons.filter(
      (l) =>
        l.vehicleId === breakdownVehicle.id &&
        l.date === todayIso &&
        l.status !== 'cancelled' &&
        l.status !== 'completed'
    )
  }, [breakdownVehicle, lessons, todayIso])

  const replacementVehicle = useMemo(() => {
    if (!breakdownVehicle || !vehicles) return null
    return (
      vehicles.find(
        (v) =>
          v.id !== breakdownVehicle.id &&
          v.vehicleType === breakdownVehicle.vehicleType &&
          v.status === 'available'
      ) ?? null
    )
  }, [breakdownVehicle, vehicles])

  const handleTriggerBreakdown = (veh: FleetVehicle) => {
    const nextStatus: VehicleStatus =
      veh.status === 'under_maintenance' ? 'available' : 'under_maintenance'
    updateVehicle.mutate({
      vehicleId: veh.id,
      patch: { status: nextStatus },
    })
    if (nextStatus === 'under_maintenance') {
      setBreakdownVehicle(veh)
    }
  }

  const handleReassignAffected = async () => {
    if (!breakdownVehicle || !replacementVehicle) return
    setIsReassigning(true)
    try {
      for (const les of affectedTodayLessons) {
        await saveLesson.mutateAsync({
          rescheduleId: les.id,
          values: {
            learnerId: les.learnerId,
            instructorId: les.instructorId,
            vehicleId: replacementVehicle.id,
            courseId: les.courseId,
            lessonType: les.lessonType,
            date: les.date,
            startTime: les.startTime,
            durationMinutes: les.durationMinutes,
            pickupLocation: les.pickupLocation,
            notes: `${les.notes ?? ''} (Moved from ${breakdownVehicle.registrationNumber} breakdown)`.trim(),
          },
        })
      }
      setReassignMsg(
        affectedTodayLessons.length > 0
          ? `Moved ${affectedTodayLessons.length} lesson(s) to ${replacementVehicle.registrationNumber} and queued learner notifications.`
          : `${breakdownVehicle.registrationNumber} marked out of service — no active lessons today were impacted.`
      )
      setBreakdownVehicle(null)
    } finally {
      setIsReassigning(false)
    }
  }

  const stats = useMemo(() => {
    if (!vehicles) return { cars: 0, scooters: 0, available: 0, maintenance: 0 }
    return {
      cars: vehicles.filter((v) => v.vehicleType === 'car').length,
      scooters: vehicles.filter((v) => v.vehicleType === 'scooter').length,
      available: vehicles.filter((v) => v.status === 'available').length,
      maintenance: vehicles.filter((v) => v.status === 'under_maintenance')
        .length,
    }
  }, [vehicles])

  const filtered = useMemo(() => {
    if (!vehicles) return []
    const q = search.trim().toLowerCase()
    return vehicles.filter((v) => {
      const matchesSearch =
        !q ||
        v.registrationNumber.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q)
      const matchesType = typeFilter === 'all' || v.vehicleType === typeFilter
      const matchesStatus = statusFilter === 'all' || v.status === statusFilter
      return matchesSearch && matchesType && matchesStatus
    })
  }, [vehicles, search, typeFilter, statusFilter])

  if (isLoading) {
    return <LoadingState rows={6} />
  }

  if (isError || !vehicles) {
    return (
      <ErrorState
        title="Unable to load vehicles"
        message="Could not fetch fleet inventory. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const inspectedVehicle =
    filtered.find((v) => v.id === inspectedId) ??
    filtered[0] ??
    vehicles[0] ??
    null

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Vehicle &amp; Fleet Management
        </h2>
        <p className="text-sm text-muted-foreground">
          Manage 12 training cars and 6 scooters, insurance/permit expiries,
          fuel &amp; repair costs, and breakdown replacements.
        </p>
      </div>

      {reassignMsg && (
        <div className="rounded-md border border-status-ready-border bg-status-ready-muted px-3.5 py-2 text-xs font-medium text-status-ready-foreground">
          {reassignMsg}
        </div>
      )}

      {/* Fleet KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Training Cars"
          value={stats.cars}
          subtitle="Dual-control fleet"
          icon={Car}
          tone="primary"
        />
        <StatCard
          title="Training Scooters"
          value={stats.scooters}
          subtitle="Two-wheeler fleet"
          icon={Car}
          tone="neutral"
        />
        <StatCard
          title="Available Now"
          value={stats.available}
          subtitle="Ready for lesson dispatch"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="Under Maintenance"
          value={stats.maintenance}
          subtitle="In service / repair"
          icon={Wrench}
          tone="warning"
        />
      </div>

      {/* Camera-Guided Borderless 3D Vehicle X-Ray */}
      {inspectedVehicle && (
        <Card className="overflow-hidden py-5">
          <div className="grid gap-6 px-5 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-7">
              <Suspense
                fallback={<Skeleton className="h-[270px] w-full rounded-lg" />}
              >
                <VehicleXRay3D
                  vehicleType={inspectedVehicle.vehicleType}
                  status={mapVehicleStatusTo3D(inspectedVehicle.status)}
                  activeTab={xrayTab}
                  badgeTitle={
                    xrayTab === 'documents'
                      ? 'Insurance & PUC'
                      : xrayTab === 'service'
                        ? 'Service & Running Cost'
                        : 'Traffic Fines Trace'
                  }
                  badgeDetail={
                    xrayTab === 'documents'
                      ? inspectedVehicle.nextServiceDue
                        ? `Due ${inspectedVehicle.nextServiceDue}`
                        : 'No upcoming expiry'
                      : xrayTab === 'service'
                        ? `₹${(inspectedVehicle.fuelExpenses + inspectedVehicle.repairExpenses).toLocaleString('en-IN')} total`
                        : `${inspectedVehicle.registrationNumber} · ${
                            inspectedVehicle.recentInstructorName ?? 'No recent lesson'
                          }`
                  }
                />
              </Suspense>
            </div>

            <div className="flex flex-col justify-between gap-4 lg:col-span-5">
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold">
                      {inspectedVehicle.model}
                    </h3>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {inspectedVehicle.registrationNumber}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground capitalize">
                    {inspectedVehicle.vehicleType} ·{' '}
                    {inspectedVehicle.transmission} ·{' '}
                    {inspectedVehicle.status.replace('_', ' ')}
                  </p>
                </div>

                {/* 3 Camera-Guided Tabs */}
                <div className="inline-flex w-full rounded-md border border-border bg-muted/40 p-0.5">
                  {(
                    [
                      { id: 'documents', label: 'Documents' },
                      { id: 'service', label: 'Service & Cost' },
                      { id: 'fines', label: 'Traffic Fines' },
                    ] as const
                  ).map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setXrayTab(id)}
                      className={`flex-1 rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        xrayTab === id
                          ? 'bg-card text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 rounded-md border border-border bg-background p-3.5 text-xs">
                  {xrayTab === 'documents' && (
                    <>
                      <p className="font-medium text-foreground">
                        Windshield · Insurance &amp; PUC Expiry
                      </p>
                      <p className="text-muted-foreground tabular-nums">
                        Next compliance check due:{' '}
                        <strong>
                          {inspectedVehicle.nextServiceDue ||
                            'No upcoming expiry recorded'}
                        </strong>
                      </p>
                    </>
                  )}
                  {xrayTab === 'service' && (
                    <>
                      <p className="font-medium text-foreground">
                        Hood &amp; Wheels · Service &amp; Cost
                      </p>
                      <p className="text-muted-foreground tabular-nums">
                        Last service:{' '}
                        {inspectedVehicle.lastServiceDate || 'No service logged'} ·
                        Total: ₹
                        {(
                          inspectedVehicle.fuelExpenses +
                          inspectedVehicle.repairExpenses
                        ).toLocaleString('en-IN')}
                      </p>
                      <p className="text-muted-foreground">
                        {inspectedVehicle.maintenanceNotes ??
                          'Engine healthy — no active breakdown alerts.'}
                      </p>
                    </>
                  )}
                  {xrayTab === 'fines' && (
                    <>
                      <p className="font-medium text-foreground">
                        Number Plate · Driver / Learner Trace
                      </p>
                      <p className="text-muted-foreground">
                        Most recent instructor:{' '}
                        <strong>
                          {inspectedVehicle.recentInstructorName ??
                            'No recent lesson'}
                        </strong>
                      </p>
                      <p className="text-muted-foreground">
                        Uses <span className="font-mono">trace_fine_driver()</span>{' '}
                        to match challan timestamps to the active lesson.
                      </p>
                    </>
                  )}
                </div>
              </div>

              <Button
                type="button"
                variant={
                  inspectedVehicle.status === 'under_maintenance'
                    ? 'outline'
                    : 'default'
                }
                onClick={() => handleTriggerBreakdown(inspectedVehicle)}
              >
                {inspectedVehicle.status === 'under_maintenance'
                  ? 'Clear Breakdown Status'
                  : 'Mark Breakdown & Reassign Lessons'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Filters */}
      <Card className="py-4">
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search registration or model..."
              className="pl-9"
            />
          </div>

          <Select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as FleetVehicleType | 'all')
            }
            aria-label="Filter by vehicle type"
          >
            <option value="all">All Types (18)</option>
            <option value="car">Cars (12)</option>
            <option value="scooter">Scooters (6)</option>
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as VehicleStatus | 'all')
            }
            aria-label="Filter by vehicle status"
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="in_use">In Use</option>
            <option value="under_maintenance">Under Maintenance</option>
          </Select>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title="No vehicles match your filters"
          description="Try clearing your search or status filter."
        />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vehicle &amp; Reg No.</TableHead>
                <TableHead>Docs &amp; Expiries</TableHead>
                <TableHead>Fuel &amp; Repair</TableHead>
                <TableHead>Recent Instructor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((veh) => {
                const hasDocs = Boolean(
                  veh.insuranceExpiry || veh.pucExpiry || veh.fitnessExpiry
                )
                return (
                  <TableRow
                    key={veh.id}
                    onClick={() => setInspectedId(veh.id)}
                    className={
                      inspectedVehicle?.id === veh.id
                        ? 'cursor-pointer bg-accent/50'
                        : 'cursor-pointer'
                    }
                  >
                    <TableCell>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <p className="font-mono text-xs font-semibold">
                            {veh.registrationNumber}
                          </p>
                          <Badge
                            variant="outline"
                            className="px-1.5 py-0 text-[10px] capitalize"
                          >
                            {veh.vehicleType}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {veh.model}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {!hasDocs ? (
                        <Badge variant="outline">No docs</Badge>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {veh.insuranceExpiry && (
                            <Badge
                              variant={getExpiryVariant(veh.insuranceExpiry)}
                              className="text-[10px] tabular-nums"
                            >
                              Ins: {veh.insuranceExpiry.slice(5)}
                            </Badge>
                          )}
                          {veh.pucExpiry && (
                            <Badge
                              variant={getExpiryVariant(veh.pucExpiry)}
                              className="text-[10px] tabular-nums"
                            >
                              PUC: {veh.pucExpiry.slice(5)}
                            </Badge>
                          )}
                          {veh.fitnessExpiry && (
                            <Badge
                              variant={getExpiryVariant(veh.fitnessExpiry)}
                              className="text-[10px] tabular-nums"
                            >
                              Fit: {veh.fitnessExpiry.slice(5)}
                            </Badge>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell
                      className="text-xs tabular-nums"
                      onClick={(e) => {
                        e.stopPropagation()
                        setInspectedId(veh.id)
                        setXrayTab('service')
                      }}
                    >
                      <p className="font-medium underline-offset-2 hover:underline">
                        Fuel: ₹{veh.fuelExpenses.toLocaleString('en-IN')}
                      </p>
                      <p className="text-muted-foreground">
                        Repair: ₹{veh.repairExpenses.toLocaleString('en-IN')}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs">
                      {veh.recentInstructorName ? (
                        <span className="font-medium text-foreground">
                          {veh.recentInstructorName}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          No recent lesson
                        </span>
                      )}
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Select
                        value={veh.status}
                        aria-label={`Change status for ${veh.registrationNumber}`}
                        className="h-8 w-36 text-xs"
                        onChange={(e) =>
                          updateVehicle.mutate({
                            vehicleId: veh.id,
                            patch: {
                              status: e.target.value as VehicleStatus,
                            },
                          })
                        }
                      >
                        <option value="available">Available</option>
                        <option value="under_maintenance">Maintenance</option>
                      </Select>
                    </TableCell>
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {veh.status === 'under_maintenance' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleTriggerBreakdown(veh)}
                        >
                          Mark Available
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setBreakdownVehicle(veh)
                          }}
                        >
                          <AlertTriangle className="size-3.5 text-amber-600" />
                          Breakdown
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Breakdown Reassignment 2-Step Guided Dialog */}
      <Dialog
        open={Boolean(breakdownVehicle)}
        onOpenChange={(open) => {
          if (!open) setBreakdownVehicle(null)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-status-conflict-foreground" />
              Vehicle Breakdown: {breakdownVehicle?.registrationNumber}
            </DialogTitle>
            <DialogDescription>
              Step 1: Review impacted lessons today. Step 2: Move them to an
              available replacement vehicle in one click.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs">
            <div className="rounded-md border border-border bg-muted/40 p-3">
              <p className="font-medium text-foreground">
                Affected Today&apos;s Lessons ({affectedTodayLessons.length})
              </p>
              {affectedTodayLessons.length === 0 ? (
                <p className="mt-1 text-muted-foreground">
                  No active lessons today are assigned to this vehicle.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {affectedTodayLessons.map((les) => (
                    <li
                      key={les.id}
                      className="flex items-center justify-between rounded border border-border bg-card px-2.5 py-1.5"
                    >
                      <span className="font-medium">{les.learnerName}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {les.startTime} · {les.instructorName}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-md border border-status-info-border bg-status-info-muted p-3 text-status-info-foreground">
              <p className="font-medium">Replacement Vehicle</p>
              <p className="mt-0.5">
                {replacementVehicle
                  ? `${replacementVehicle.registrationNumber} (${replacementVehicle.model})`
                  : 'No matching spare vehicle currently marked available.'}
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBreakdownVehicle(null)}
            >
              Close
            </Button>
            <Button
              disabled={isReassigning || !replacementVehicle}
              onClick={() => void handleReassignAffected()}
            >
              {isReassigning
                ? 'Moving Lessons...'
                : 'Move Lessons to Available Car & Notify Learners'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

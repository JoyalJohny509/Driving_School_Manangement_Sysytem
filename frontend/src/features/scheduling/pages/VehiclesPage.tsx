import { useMemo, useState } from 'react'
import { AlertTriangle, Car, CheckCircle2, Search, Wrench } from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { StatCard } from '@/features/office/components/StatCard'
import {
  useInstructors,
  useReportVehicleBreakdown,
  useScheduledLessons,
  useUpdateVehicle,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import type { FleetVehicle, FleetVehicleType, VehicleStatus } from '../types'

export function VehiclesPage() {
  const { data: vehicles, isLoading, isError, refetch } = useVehicles()
  const { data: instructors = [] } = useInstructors()
  const { data: lessons = [] } = useScheduledLessons()
  const updateVehicle = useUpdateVehicle()
  const reportBreakdown = useReportVehicleBreakdown()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<FleetVehicleType | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<VehicleStatus | 'all'>('all')

  const [breakdownVehicle, setBreakdownVehicle] =
    useState<FleetVehicle | null>(null)
  const [breakdownReason, setBreakdownReason] = useState('')
  const [replacementId, setReplacementId] = useState('')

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

  const affectedLessons = useMemo(() => {
    if (!breakdownVehicle) return []
    return lessons.filter(
      (l) => l.vehicleId === breakdownVehicle.id && l.status === 'scheduled'
    )
  }, [breakdownVehicle, lessons])

  const replacementOptions = useMemo(() => {
    if (!breakdownVehicle || !vehicles) return []
    return vehicles.filter(
      (v) =>
        v.id !== breakdownVehicle.id &&
        v.vehicleType === breakdownVehicle.vehicleType &&
        v.status === 'available'
    )
  }, [breakdownVehicle, vehicles])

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

  const handleConfirmBreakdown = async () => {
    if (!breakdownVehicle || !breakdownReason.trim()) return
    await reportBreakdown.mutateAsync({
      vehicleId: breakdownVehicle.id,
      reason: breakdownReason.trim(),
      replacementVehicleId: replacementId || undefined,
    })
    setBreakdownVehicle(null)
    setBreakdownReason('')
    setReplacementId('')
  }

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
                <TableHead>Assigned Instructor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((veh) => {
                const highCost =
                  veh.breakdownCount >= 2 || veh.repairExpenses >= 10000
                return (
                  <TableRow key={veh.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-mono text-xs font-semibold">
                            {veh.registrationNumber}
                          </p>
                          {highCost && (
                            <Badge variant="destructive" className="text-[10px]">
                              High Cost / Breakdowns ({veh.breakdownCount})
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {veh.model} · {veh.transmission}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <p>Ins: {veh.insuranceExpiry}</p>
                      <p className="text-muted-foreground">
                        Permit: {veh.permitExpiry}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs">
                      <p>Fuel: ₹{veh.fuelExpenses.toLocaleString('en-IN')}</p>
                      <p className="text-muted-foreground">
                        Repair: ₹{veh.repairExpenses.toLocaleString('en-IN')}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Select
                        value={veh.assignedInstructorId ?? ''}
                        aria-label={`Assign instructor for ${veh.registrationNumber}`}
                        className="h-8 w-40 text-xs"
                        onChange={(e) =>
                          updateVehicle.mutate({
                            vehicleId: veh.id,
                            patch: {
                              assignedInstructorId: e.target.value || null,
                            },
                          })
                        }
                      >
                        <option value="">Unassigned</option>
                        {instructors
                          .filter((i) => i.status === 'active')
                          .map((inst) => (
                            <option key={inst.id} value={inst.id}>
                              {inst.name}
                            </option>
                          ))}
                      </Select>
                    </TableCell>
                    <TableCell>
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
                        <option value="in_use">In Use</option>
                        <option value="under_maintenance">
                          Under Maintenance
                        </option>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      {veh.status !== 'under_maintenance' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setBreakdownVehicle(veh)
                            setBreakdownReason('')
                            setReplacementId('')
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

      {/* Breakdown Dialog */}
      <Dialog
        open={Boolean(breakdownVehicle)}
        onOpenChange={(open) => {
          if (!open) setBreakdownVehicle(null)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Report Vehicle Breakdown — {breakdownVehicle?.registrationNumber}
            </DialogTitle>
            <DialogDescription>
              Marks vehicle unavailable, swaps affected scheduled lessons to a
              replacement vehicle, and notifies learners.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            <div className="rounded-lg border bg-muted/40 p-3 text-xs">
              <p className="font-semibold">
                Affected Scheduled Lessons: {affectedLessons.length}
              </p>
              {affectedLessons.map((l) => (
                <p key={l.id} className="mt-1 text-muted-foreground">
                  • {l.date} {l.startTime} — {l.learnerName} ({l.instructorName})
                </p>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bd-reason">Breakdown Reason *</Label>
              <Textarea
                id="bd-reason"
                value={breakdownReason}
                onChange={(e) => setBreakdownReason(e.target.value)}
                placeholder="e.g. Clutch cable snapped during morning session"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bd-replace">
                Suggested Replacement Vehicle ({replacementOptions.length}{' '}
                available)
              </Label>
              <Select
                id="bd-replace"
                value={replacementId}
                onChange={(e) => setReplacementId(e.target.value)}
              >
                <option value="">
                  Do not auto-swap (reschedule manually)
                </option>
                {replacementOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.registrationNumber} — {opt.model} ({opt.transmission})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBreakdownVehicle(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={
                !breakdownReason.trim() || reportBreakdown.isPending
              }
              onClick={() => void handleConfirmBreakdown()}
            >
              {reportBreakdown.isPending
                ? 'Processing...'
                : 'Confirm Breakdown & Notify'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

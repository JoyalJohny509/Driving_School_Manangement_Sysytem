import { useMemo, useState } from 'react'
import { Car, CheckCircle2, Search, Wrench } from 'lucide-react'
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
  useInstructors,
  useUpdateVehicle,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import type { FleetVehicleType, VehicleStatus } from '../types'

export function VehiclesPage() {
  const { data: vehicles, isLoading, isError, refetch } = useVehicles()
  const { data: instructors = [] } = useInstructors()
  const updateVehicle = useUpdateVehicle()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<FleetVehicleType | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<VehicleStatus | 'all'>('all')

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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Vehicle &amp; Fleet Management
        </h2>
        <p className="text-sm text-muted-foreground">
          Manage 12 training cars and 6 scooters, instructor assignments, and
          maintenance schedules.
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
                <TableHead>Type &amp; Transmission</TableHead>
                <TableHead>Assigned Instructor</TableHead>
                <TableHead>Maintenance Info</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((veh) => (
                <TableRow key={veh.id}>
                  <TableCell>
                    <div className="space-y-0.5">
                      <p className="font-mono text-xs font-semibold">
                        {veh.registrationNumber}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {veh.model}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="outline" className="capitalize">
                        {veh.vehicleType}
                      </Badge>
                      <Badge variant="secondary" className="capitalize">
                        {veh.transmission}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={veh.assignedInstructorId ?? ''}
                      aria-label={`Assign instructor for ${veh.registrationNumber}`}
                      className="h-8 w-44 text-xs"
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
                  <TableCell className="text-xs">
                    <p>Next due: {veh.nextServiceDue}</p>
                    <p className="text-muted-foreground">
                      {veh.maintenanceNotes ?? `Last: ${veh.lastServiceDate}`}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          veh.status === 'available'
                            ? 'success'
                            : veh.status === 'in_use'
                              ? 'default'
                              : 'warning'
                        }
                        className="capitalize"
                      >
                        {veh.status.replace('_', ' ')}
                      </Badge>
                      <Select
                        value={veh.status}
                        aria-label={`Change status for ${veh.registrationNumber}`}
                        className="h-7 w-36 text-xs"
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
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}


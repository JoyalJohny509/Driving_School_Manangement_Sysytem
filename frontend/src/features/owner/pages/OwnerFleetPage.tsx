import { Car, CheckCircle2, Wrench } from 'lucide-react'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { StatCard } from '@/features/office/components/StatCard'
import { VehicleUtilizationChart } from '../components/OwnerCharts'
import { useOwnerAnalytics } from '../hooks/useOwnerQueries'

export function OwnerFleetPage() {
  const { data, isLoading, isError, refetch } = useOwnerAnalytics()

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load Vehicle Analytics"
        message="Could not fetch fleet utilization and maintenance metrics. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const { vehicleAnalytics } = data

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold tracking-tight">
          Vehicle Analytics &amp; Maintenance
        </h2>
        <Badge variant={data.isMockAnalytics ? 'warning' : 'success'}>
          {data.isMockAnalytics ? 'Demo Analytics' : 'Live'}
        </Badge>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Fleet"
          value={vehicleAnalytics.totalCars + vehicleAnalytics.totalScooters}
          subtitle={`${vehicleAnalytics.totalCars} cars · ${vehicleAnalytics.totalScooters} scooters`}
          icon={Car}
          tone="primary"
        />
        <StatCard
          title="Available"
          value={vehicleAnalytics.available}
          subtitle="Ready for booking"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="In Use"
          value={vehicleAnalytics.inUse}
          subtitle="Assigned to active slots"
          icon={Car}
          tone="neutral"
        />
        <StatCard
          title="Under Maintenance"
          value={vehicleAnalytics.underMaintenance}
          subtitle="Scheduled / active service"
          icon={Wrench}
          tone="warning"
        />
      </div>

      <VehicleUtilizationChart items={vehicleAnalytics.items} />

      {/* Maintenance & Utilization Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Fleet Utilization &amp; Maintenance Schedule
          </CardTitle>
          <CardDescription>
            Utilization rates, last service dates, and upcoming maintenance
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vehicle</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Utilization</TableHead>
                <TableHead>Last Service</TableHead>
                <TableHead>Next Service Due</TableHead>
                <TableHead>Status &amp; Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vehicleAnalytics.items.map((veh) => (
                <TableRow key={veh.vehicleId}>
                  <TableCell>
                    <p className="font-mono text-xs font-semibold">
                      {veh.registrationNumber}
                    </p>
                    <p className="text-xs text-muted-foreground">{veh.model}</p>
                  </TableCell>
                  <TableCell className="capitalize">{veh.vehicleType}</TableCell>
                  <TableCell className="font-semibold">
                    {veh.utilizationPercent}%
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {veh.lastServiceDate}
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    {veh.nextServiceDue}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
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
                      {veh.maintenanceNotes && (
                        <p className="text-xs text-muted-foreground">
                          {veh.maintenanceNotes}
                        </p>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}


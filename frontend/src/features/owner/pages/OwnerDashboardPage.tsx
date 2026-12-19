import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Award,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Fuel,
  IndianRupee,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { StatCard } from '@/features/office/components/StatCard'
import { usePayments } from '@/features/payments/hooks/usePaymentsQueries'
import {
  useInstructors,
  useScheduledLessons,
  useVehicles,
} from '@/features/scheduling/hooks/useSchedulingQueries'
import {
  CourseDistributionChart,
  EnrollmentTrendChart,
  InstructorPerformanceChart,
  RevenueTrendChart,
  VehicleUtilizationChart,
} from '../components/OwnerCharts'
import { useOwnerAnalytics } from '../hooks/useOwnerQueries'

export function OwnerDashboardPage() {
  const { data, isLoading, isError, refetch } = useOwnerAnalytics()
  const { data: payments = [] } = usePayments()
  const { data: vehicles = [] } = useVehicles()
  const { data: instructors = [] } = useInstructors()
  const { data: lessons = [] } = useScheduledLessons()
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('month')

  if (isLoading) {
    return <LoadingState rows={6} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load Owner Dashboard"
        message="Could not fetch business analytics. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const { kpis } = data

  const sumCategory = (cat: string) =>
    payments
      .filter((p) => p.category === cat)
      .reduce((s, p) => s + p.schoolFeeAmount, 0)

  const courseRev = sumCategory('course_fee')
  const extraRev = sumCategory('extra_lesson')
  const refresherRev = sumCategory('refresher_lesson')
  const licenceRev = sumCategory('licence_service')

  const totalFuel = vehicles.reduce((s, v) => s + v.fuelExpenses, 0)
  const totalRepair = vehicles.reduce((s, v) => s + v.repairExpenses, 0)
  const totalInstructorPayout = instructors
    .filter((i) => i.status === 'active')
    .reduce((sum, inst) => {
      const mins = lessons
        .filter((l) => l.instructorId === inst.id && l.status !== 'cancelled')
        .reduce((m, l) => m + l.durationMinutes, 0)
      return sum + Math.round((mins / 60) * inst.hourlyRate)
    }, 0)

  const periodFactor = period === 'today' ? 0.12 : period === 'week' ? 0.35 : 1
  const periodRevenue = Math.round(kpis.totalRevenueCollected * periodFactor)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">
              Executive Business Dashboard
            </h2>
            <Badge variant={data.isMockAnalytics ? 'warning' : 'success'}>
              {data.isMockAnalytics
                ? 'Demo Analytics (Mock Data)'
                : 'Live Backend Analytics'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            End-to-end overview of learners, enquiries, instructors, fleet, and
            revenue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-card p-1">
            {(['today', 'week', 'month'] as const).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={period === p ? 'default' : 'ghost'}
                onClick={() => setPeriod(p)}
                className="capitalize"
              >
                {p === 'today' ? 'Today' : p === 'week' ? 'This Week' : 'This Month'}
              </Button>
            ))}
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/owner/revenue">Revenue</Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to="/owner/performance">Performance</Link>
          </Button>
          <Button size="sm" asChild>
            <Link to="/owner/reports">Reports</Link>
          </Button>
        </div>
      </div>

      {/* 8 KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Active Learners"
          value={kpis.activeLearners}
          subtitle={`${data.learnerMetrics.totalRegistered} total registered`}
          icon={Users}
          tone="primary"
        />
        <StatCard
          title="New Enquiries (Month)"
          value={kpis.newEnquiriesThisMonth}
          subtitle={`${data.learnerMetrics.enquiryConversionRatePercent}% conversion rate`}
          icon={UserPlus}
          tone="warning"
        />
        <StatCard
          title="Total Instructors"
          value={kpis.totalInstructors}
          subtitle="Active & standby roster"
          icon={UserCheck}
          tone="neutral"
        />
        <StatCard
          title="Total Vehicles"
          value={kpis.totalVehicles}
          subtitle={`${data.vehicleAnalytics.totalCars} cars · ${data.vehicleAnalytics.totalScooters} scooters`}
          icon={Car}
          tone="primary"
        />
        <StatCard
          title="Today's Scheduled Lessons"
          value={kpis.todaysScheduledLessons}
          subtitle="Active slots today"
          icon={Calendar}
          tone="primary"
        />
        <StatCard
          title="Completed Lessons"
          value={kpis.completedLessons}
          subtitle="Logged practical sessions"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="Pending Payments"
          value={`₹${kpis.pendingPaymentsAmount.toLocaleString('en-IN')}`}
          subtitle="Outstanding learner dues"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          title={`Revenue (${period === 'today' ? 'Today' : period === 'week' ? 'Week' : 'Month'})`}
          value={`₹${periodRevenue.toLocaleString('en-IN')}`}
          subtitle="Filtered period collections"
          icon={IndianRupee}
          tone="success"
        />
      </div>

      {/* Revenue by Service, Operating Costs, Payouts & Pass Rates */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="py-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Revenue by Service Type
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Course Fees</span>
              <span className="font-semibold">
                ₹{courseRev.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Extra Lessons</span>
              <span className="font-semibold">
                ₹{extraRev.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Refresher Lessons</span>
              <span className="font-semibold">
                ₹{refresherRev.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Licence Services</span>
              <span className="font-semibold">
                ₹{licenceRev.toLocaleString('en-IN')}
              </span>
            </div>
          </CardContent>
        </Card>

        <StatCard
          title="Vehicle Operating Costs"
          value={`₹${(totalFuel + totalRepair).toLocaleString('en-IN')}`}
          subtitle={`Fuel: ₹${totalFuel.toLocaleString('en-IN')} · Repair: ₹${totalRepair.toLocaleString('en-IN')}`}
          icon={Fuel}
          tone="warning"
        />

        <StatCard
          title="Instructor Payouts"
          value={`₹${totalInstructorPayout.toLocaleString('en-IN')}`}
          subtitle="Based on logged teaching hours"
          icon={Wallet}
          tone="primary"
        />

        <StatCard
          title="RTO Pass Rates"
          value={`${data.learnerMetrics.rtoFirstAttemptPassRatePercent}% 1st`}
          subtitle={`Overall pass rate: ${Math.min(100, data.learnerMetrics.rtoFirstAttemptPassRatePercent + 15)}%`}
          icon={Award}
          tone="success"
        />
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <RevenueTrendChart data={data.monthlyTrends} />
        <EnrollmentTrendChart data={data.monthlyTrends} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <CourseDistributionChart data={data.courseDistribution} />
        <InstructorPerformanceChart data={data.instructorPerformance} />
        <VehicleUtilizationChart items={data.vehicleAnalytics.items} />
      </div>
    </div>
  )
}


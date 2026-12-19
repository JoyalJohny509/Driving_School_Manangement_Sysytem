import { Link } from 'react-router-dom'
import {
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  IndianRupee,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { StatCard } from '@/features/office/components/StatCard'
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

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link to="/owner/revenue">Revenue Analytics</Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to="/owner/performance">Learner &amp; Instructor KPIs</Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to="/owner/expenses">Vehicle Analytics</Link>
          </Button>
          <Button size="sm" asChild>
            <Link to="/owner/reports">Operational Reports</Link>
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
          title="Total Revenue Collected"
          value={`₹${kpis.totalRevenueCollected.toLocaleString('en-IN')}`}
          subtitle="Current period collections"
          icon={IndianRupee}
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


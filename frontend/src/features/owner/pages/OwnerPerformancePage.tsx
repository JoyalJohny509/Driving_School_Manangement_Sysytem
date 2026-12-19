import { Award, Download, Star, TrendingUp, Users } from 'lucide-react'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import {
  CourseDistributionChart,
  EnrollmentTrendChart,
  InstructorPerformanceChart,
} from '../components/OwnerCharts'
import { useOwnerAnalytics } from '../hooks/useOwnerQueries'

export function OwnerPerformancePage() {
  const { data, isLoading, isError, refetch } = useOwnerAnalytics()

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load Learner & Instructor Analytics"
        message="Could not fetch performance metrics. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const { learnerMetrics, instructorPerformance } = data

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold tracking-tight">
          Learner &amp; Instructor Performance
        </h2>
        <Badge variant={data.isMockAnalytics ? 'warning' : 'success'}>
          {data.isMockAnalytics ? 'Demo Analytics' : 'Live'}
        </Badge>
      </div>

      {/* Learner Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Registered Learners"
          value={learnerMetrics.totalRegistered}
          subtitle={`${learnerMetrics.activeEnrollments} active · ${learnerMetrics.completedEnrollments} completed`}
          icon={Users}
          tone="primary"
        />
        <StatCard
          title="Cancelled Enrollments"
          value={learnerMetrics.cancelledEnrollments}
          subtitle="Across current cycle"
          icon={Users}
          tone="neutral"
        />
        <StatCard
          title="Enquiry Conversion Rate"
          value={`${learnerMetrics.enquiryConversionRatePercent}%`}
          subtitle="Enquiries converted to learners"
          icon={TrendingUp}
          tone="success"
        />
        <StatCard
          title="RTO First-Attempt Pass Rate"
          value={`${learnerMetrics.rtoFirstAttemptPassRatePercent}%`}
          subtitle="Based on completed 1st attempts"
          icon={Award}
          tone="warning"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <EnrollmentTrendChart data={data.monthlyTrends} />
        <CourseDistributionChart data={data.courseDistribution} />
      </div>

      <InstructorPerformanceChart data={instructorPerformance} />

      {/* Instructor Comparison Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Instructor Performance &amp; Workload Comparison
          </CardTitle>
          <CardDescription>
            Completed lessons, upcoming workload, availability, and learner
            ratings
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Instructor</TableHead>
                <TableHead>Specialization</TableHead>
                <TableHead>Availability</TableHead>
                <TableHead>Completed</TableHead>
                <TableHead>Workload</TableHead>
                <TableHead>Avg Rating</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {instructorPerformance.map((inst) => (
                <TableRow key={inst.instructorId}>
                  <TableCell className="font-medium">{inst.name}</TableCell>
                  <TableCell className="capitalize">
                    {inst.specialization}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {inst.availability}
                  </TableCell>
                  <TableCell className="font-semibold">
                    {inst.lessonsCompleted}
                  </TableCell>
                  <TableCell>{inst.upcomingWorkload} scheduled</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                      <Star className="size-3.5 fill-current" />
                      {inst.averageRating}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        inst.status === 'active' ? 'success' : 'secondary'
                      }
                      className="capitalize"
                    >
                      {inst.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {/* Instructor Payroll Estimate (hours x rate) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">
              Instructor Payroll Summary (Hours &times; Rate)
            </CardTitle>
            <CardDescription>
              Estimated payout from completed lessons (45m car / 30m scooter)
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const rows = instructorPerformance.map((inst) => {
                const hrs =
                  Math.round(
                    inst.lessonsCompleted *
                      (inst.specialization === 'scooter' ? 0.5 : 0.75) *
                      100
                  ) / 100
                const rate = inst.specialization === 'scooter' ? 350 : 450
                return [
                  inst.name,
                  inst.specialization,
                  inst.lessonsCompleted,
                  hrs.toFixed(2),
                  rate,
                  (hrs * rate).toFixed(2),
                ].join(',')
              })
              const csv = [
                'Instructor,Specialization,Completed Lessons,Hours Taught,Hourly Rate (INR),Payout (INR)',
                ...rows,
              ].join('\n')
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = 'instructor_payroll.csv'
              a.click()
              URL.revokeObjectURL(url)
            }}
          >
            <Download className="size-4" />
            Export CSV
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Instructor</TableHead>
                <TableHead>Completed Lessons</TableHead>
                <TableHead>Hours Taught</TableHead>
                <TableHead>Hourly Rate</TableHead>
                <TableHead className="text-right">Estimated Payout</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {instructorPerformance.map((inst) => {
                const hours =
                  inst.lessonsCompleted *
                  (inst.specialization === 'scooter' ? 0.5 : 0.75)
                const rate = inst.specialization === 'scooter' ? 350 : 450
                const payout = Math.round(hours * rate)
                return (
                  <TableRow key={`payroll-${inst.instructorId}`}>
                    <TableCell className="font-medium">{inst.name}</TableCell>
                    <TableCell>{inst.lessonsCompleted}</TableCell>
                    <TableCell>{hours.toFixed(2)} hrs</TableCell>
                    <TableCell>₹{rate}/hr</TableCell>
                    <TableCell className="text-right font-semibold">
                      ₹{payout.toLocaleString('en-IN')}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}


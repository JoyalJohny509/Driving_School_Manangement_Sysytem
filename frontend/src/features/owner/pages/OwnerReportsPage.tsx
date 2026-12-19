import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useLicences } from '@/features/office/hooks/useOfficeQueries'
import { useLearnerFeeSummaries } from '@/features/payments/hooks/usePaymentsQueries'
import { useScheduledLessons } from '@/features/scheduling/hooks/useSchedulingQueries'
import { useOwnerAnalytics } from '../hooks/useOwnerQueries'
import { downloadCsv } from '../utils/csvExport'

type ReportKey =
  | 'daily_lessons'
  | 'monthly_enrollments'
  | 'payments_dues'
  | 'instructor_performance'
  | 'vehicle_utilization'
  | 'rto_tests'

const REPORT_TABS: Array<{ key: ReportKey; label: string }> = [
  { key: 'daily_lessons', label: 'Daily Lesson Summary' },
  { key: 'monthly_enrollments', label: 'Monthly Enrollment' },
  { key: 'payments_dues', label: 'Payments & Dues' },
  { key: 'instructor_performance', label: 'Instructor Performance' },
  { key: 'vehicle_utilization', label: 'Vehicle Utilization' },
  { key: 'rto_tests', label: 'RTO Test Results' },
]

export function OwnerReportsPage() {
  const { data: analytics, isLoading, isError, refetch } = useOwnerAnalytics()
  const { data: lessons = [] } = useScheduledLessons()
  const { data: feeSummaries = [] } = useLearnerFeeSummaries()
  const { data: licences = [] } = useLicences()

  const [activeReport, setActiveReport] = useState<ReportKey>('daily_lessons')
  const [dateFilter, setDateFilter] = useState(() => new Date().toISOString().split('T')[0])

  const dailyLessons = useMemo(
    () => lessons.filter((l) => !dateFilter || l.date === dateFilter),
    [lessons, dateFilter]
  )

  const rtoTests = useMemo(
    () =>
      licences.flatMap((lic) =>
        lic.rtoTests.map((t) => ({
          learnerName: lic.learnerName,
          licenceNumber: lic.licenceNumber,
          ...t,
        }))
      ),
    [licences]
  )

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !analytics) {
    return (
      <ErrorState
        title="Unable to load Operational Reports"
        message="Could not generate report data. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const handleExportCsv = () => {
    switch (activeReport) {
      case 'daily_lessons':
        downloadCsv(
          `daily-lessons-${dateFilter || 'all'}.csv`,
          ['ID', 'Date', 'Start', 'Duration', 'Learner', 'Instructor', 'Vehicle', 'Status'],
          dailyLessons.map((l) => [
            l.id,
            l.date,
            l.startTime,
            l.durationMinutes,
            l.learnerName,
            l.instructorName,
            l.vehicleRegistration,
            l.status,
          ])
        )
        break
      case 'monthly_enrollments':
        downloadCsv(
          'monthly-enrollments.csv',
          ['Month', 'Enrollments', 'Revenue'],
          analytics.monthlyTrends.map((m) => [m.month, m.enrollments, m.revenue])
        )
        break
      case 'payments_dues':
        downloadCsv(
          'payments-outstanding-dues.csv',
          ['Enrollment ID', 'Learner', 'Course', 'Total Fee', 'Paid', 'Balance', 'Status'],
          feeSummaries.map((s) => [
            s.enrollmentId,
            s.learnerName,
            s.courseName,
            s.totalFee,
            s.paidAmount,
            s.remainingBalance,
            s.paymentStatus,
          ])
        )
        break
      case 'instructor_performance':
        downloadCsv(
          'instructor-performance.csv',
          ['Instructor', 'Specialization', 'Completed', 'Upcoming', 'Avg Rating', 'Status'],
          analytics.instructorPerformance.map((i) => [
            i.name,
            i.specialization,
            i.lessonsCompleted,
            i.upcomingWorkload,
            i.averageRating,
            i.status,
          ])
        )
        break
      case 'vehicle_utilization':
        downloadCsv(
          'vehicle-utilization.csv',
          ['Reg No', 'Model', 'Type', 'Utilization %', 'Next Service', 'Status'],
          analytics.vehicleAnalytics.items.map((v) => [
            v.registrationNumber,
            v.model,
            v.vehicleType,
            v.utilizationPercent,
            v.nextServiceDue,
            v.status,
          ])
        )
        break
      case 'rto_tests':
        downloadCsv(
          'rto-test-results.csv',
          ['Learner', 'Licence No', 'Attempt', 'Date', 'Location', 'Ref', 'Status'],
          rtoTests.map((t) => [
            t.learnerName,
            t.licenceNumber,
            t.attemptNumber,
            t.testDate,
            t.rtoLocation,
            t.bookingReference,
            t.status,
          ])
        )
        break
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">
              Operational Reports
            </h2>
            <Badge variant={analytics.isMockAnalytics ? 'warning' : 'success'}>
              {analytics.isMockAnalytics ? 'Demo Report Data' : 'Live'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Filter, preview, print, or export CSV operational reports.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          {activeReport === 'daily_lessons' && (
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-9 w-40"
              aria-label="Filter report date"
            />
          )}
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="size-4" />
            Export CSV
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" />
            Print
          </Button>
        </div>
      </div>

      {/* Report Selector */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {REPORT_TABS.map((tab) => (
          <Button
            key={tab.key}
            size="sm"
            variant={activeReport === tab.key ? 'default' : 'outline'}
            onClick={() => setActiveReport(tab.key)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {/* Active Report Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {REPORT_TABS.find((t) => t.key === activeReport)?.label}
          </CardTitle>
          <CardDescription>
            Generated from current DriveFlow workspace records
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {activeReport === 'daily_lessons' && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Learner</TableHead>
                  <TableHead>Instructor</TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailyLessons.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-mono text-xs">
                      {l.startTime} ({l.durationMinutes}m)
                    </TableCell>
                    <TableCell className="font-medium">{l.learnerName}</TableCell>
                    <TableCell>{l.instructorName}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {l.vehicleRegistration}
                    </TableCell>
                    <TableCell className="capitalize">{l.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {activeReport === 'monthly_enrollments' && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead>New Enrollments</TableHead>
                  <TableHead className="text-right">Revenue (₹)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics.monthlyTrends.map((m) => (
                  <TableRow key={m.month}>
                    <TableCell className="font-medium">{m.month}</TableCell>
                    <TableCell>{m.enrollments}</TableCell>
                    <TableCell className="text-right font-semibold">
                      ₹{m.revenue.toLocaleString('en-IN')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {activeReport === 'payments_dues' && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Learner</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Total Fee</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {feeSummaries.map((s) => (
                  <TableRow key={s.enrollmentId}>
                    <TableCell className="font-medium">{s.learnerName}</TableCell>
                    <TableCell className="text-xs">{s.courseName}</TableCell>
                    <TableCell>₹{s.totalFee.toLocaleString('en-IN')}</TableCell>
                    <TableCell>₹{s.paidAmount.toLocaleString('en-IN')}</TableCell>
                    <TableCell className="font-semibold">
                      ₹{s.remainingBalance.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="capitalize">
                      {s.paymentStatus}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {activeReport === 'instructor_performance' && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Instructor</TableHead>
                  <TableHead>Specialization</TableHead>
                  <TableHead>Completed</TableHead>
                  <TableHead>Workload</TableHead>
                  <TableHead>Rating</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics.instructorPerformance.map((i) => (
                  <TableRow key={i.instructorId}>
                    <TableCell className="font-medium">{i.name}</TableCell>
                    <TableCell className="capitalize">
                      {i.specialization}
                    </TableCell>
                    <TableCell>{i.lessonsCompleted}</TableCell>
                    <TableCell>{i.upcomingWorkload}</TableCell>
                    <TableCell>{i.averageRating} / 5</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {activeReport === 'vehicle_utilization' && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Registration</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Utilization</TableHead>
                  <TableHead>Next Service</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics.vehicleAnalytics.items.map((v) => (
                  <TableRow key={v.vehicleId}>
                    <TableCell className="font-mono text-xs">
                      {v.registrationNumber}
                    </TableCell>
                    <TableCell>{v.model}</TableCell>
                    <TableCell>{v.utilizationPercent}%</TableCell>
                    <TableCell>{v.nextServiceDue}</TableCell>
                    <TableCell className="capitalize">
                      {v.status.replace('_', ' ')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {activeReport === 'rto_tests' && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Learner</TableHead>
                  <TableHead>Attempt</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>RTO Location</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rtoTests.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.learnerName}</TableCell>
                    <TableCell>#{t.attemptNumber}</TableCell>
                    <TableCell>{t.testDate}</TableCell>
                    <TableCell className="text-xs">{t.rtoLocation}</TableCell>
                    <TableCell className="capitalize">{t.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}


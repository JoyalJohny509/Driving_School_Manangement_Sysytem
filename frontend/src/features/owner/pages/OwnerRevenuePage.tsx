import { useMemo, useState } from 'react'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { RevenueTrendChart } from '../components/OwnerCharts'
import { useOwnerAnalytics } from '../hooks/useOwnerQueries'

export function OwnerRevenuePage() {
  const { data, isLoading, isError, refetch } = useOwnerAnalytics()
  const [range, setRange] = useState<'3m' | '6m'>('6m')

  const filteredTrends = useMemo(() => {
    if (!data) return []
    return range === '3m'
      ? data.monthlyTrends.slice(-3)
      : data.monthlyTrends
  }, [data, range])

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load Revenue Analytics"
        message="Could not fetch revenue metrics. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const { paymentTypeBreakdown, courseDistribution, kpis } = data
  const totalSplit =
    paymentTypeBreakdown.fullPaymentAmount +
    paymentTypeBreakdown.installmentAmount
  const fullPct =
    totalSplit > 0
      ? Math.round((paymentTypeBreakdown.fullPaymentAmount / totalSplit) * 100)
      : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">
              Revenue Analytics
            </h2>
            <Badge variant={data.isMockAnalytics ? 'warning' : 'success'}>
              {data.isMockAnalytics ? 'Demo Analytics' : 'Live'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Monthly revenue trends, course breakdown, installment split, and
            outstanding dues.
          </p>
        </div>

        <Select
          value={range}
          onChange={(e) => setRange(e.target.value as '3m' | '6m')}
          className="w-44"
          aria-label="Select date range"
        >
          <option value="3m">Last 3 Months</option>
          <option value="6m">Last 6 Months</option>
        </Select>
      </div>

      {/* Monthly Revenue Chart */}
      <RevenueTrendChart data={filteredTrends} />

      {/* Full vs Installment & Outstanding Summary */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Full Payment vs Installment Breakdown
            </CardTitle>
            <CardDescription>
              Distribution of collected revenue by payment structure
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex justify-between">
              <span>
                Full Payments ({paymentTypeBreakdown.fullPaymentCount})
              </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                ₹{paymentTypeBreakdown.fullPaymentAmount.toLocaleString('en-IN')}{' '}
                ({fullPct}%)
              </span>
            </div>
            <div className="flex justify-between">
              <span>
                Installments ({paymentTypeBreakdown.installmentCount})
              </span>
              <span className="font-semibold text-primary">
                ₹{paymentTypeBreakdown.installmentAmount.toLocaleString('en-IN')}{' '}
                ({100 - fullPct}%)
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-primary/20">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${fullPct}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Outstanding Payment Summary
            </CardTitle>
            <CardDescription>
              Pending balances across active enrollments
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">Collected</p>
              <p className="text-2xl font-bold text-emerald-600">
                ₹{kpis.totalRevenueCollected.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">Outstanding</p>
              <p className="text-2xl font-bold text-amber-600">
                ₹{kpis.pendingPaymentsAmount.toLocaleString('en-IN')}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Revenue by Course */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Revenue Breakdown by Course</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Course</TableHead>
                <TableHead>Enrolled Learners</TableHead>
                <TableHead className="text-right">Collected Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {courseDistribution.map((c) => (
                <TableRow key={c.courseName}>
                  <TableCell className="font-medium">{c.courseName}</TableCell>
                  <TableCell>{c.learners}</TableCell>
                  <TableCell className="text-right font-semibold">
                    ₹{c.revenue.toLocaleString('en-IN')}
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


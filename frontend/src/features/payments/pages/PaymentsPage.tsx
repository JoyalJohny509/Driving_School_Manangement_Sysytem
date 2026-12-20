import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  IndianRupee,
  Plus,
  Search,
} from 'lucide-react'
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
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
import type { PaymentMode } from '@/features/office/enrollmentTypes'
import {
  useInstructors,
  useScheduledLessons,
} from '@/features/scheduling/hooks/useSchedulingQueries'
import { GstInvoiceDialog } from '../components/GstInvoiceDialog'
import { RecordPaymentDialog } from '../components/RecordPaymentDialog'
import { RevenueCharts } from '../components/RevenueCharts'
import {
  useLearnerFeeSummaries,
  usePayments,
} from '../hooks/usePaymentsQueries'
import type { PaymentRecordStatus, PaymentTransaction } from '../types'

export function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    data: payments,
    isLoading: paymentsLoading,
    isError: paymentsError,
    refetch: refetchPayments,
  } = usePayments()
  const {
    data: summaries,
    isLoading: summariesLoading,
    isError: summariesError,
    refetch: refetchSummaries,
  } = useLearnerFeeSummaries()
  const { data: instructors = [] } = useInstructors()
  const { data: lessons = [] } = useScheduledLessons()

  const [search, setSearch] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [modeFilter, setModeFilter] = useState<PaymentMode | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<
    PaymentRecordStatus | 'all'
  >('all')

  const [recordOpen, setRecordOpen] = useState(false)
  const [defaultEnrollmentId, setDefaultEnrollmentId] = useState<
    string | undefined
  >(undefined)
  const [invoiceTx, setInvoiceTx] = useState<PaymentTransaction | null>(null)

  const enrollmentIdParam = searchParams.get('enrollmentId')

  useEffect(() => {
    if (!enrollmentIdParam) return
    setDefaultEnrollmentId(enrollmentIdParam)
    setRecordOpen(true)
  }, [enrollmentIdParam])

  const handleRecordOpenChange = (open: boolean) => {
    setRecordOpen(open)
    if (!open && enrollmentIdParam) {
      const next = new URLSearchParams(searchParams)
      next.delete('enrollmentId')
      setSearchParams(next, { replace: true })
    }
  }

  const stats = useMemo(() => {
    const totalCollected = (payments ?? []).reduce(
      (sum, tx) => sum + tx.amount,
      0
    )
    const totalPending = (summaries ?? []).reduce(
      (sum, s) => sum + s.remainingBalance,
      0
    )
    const completedCount = (payments ?? []).filter(
      (tx) => tx.status === 'completed'
    ).length
    const partialCount = (payments ?? []).filter(
      (tx) => tx.status === 'partial'
    ).length
    return { totalCollected, totalPending, completedCount, partialCount }
  }, [payments, summaries])

  const filteredPayments = useMemo(() => {
    if (!payments) return []
    const q = search.trim().toLowerCase()
    return payments.filter((tx) => {
      const matchesSearch =
        !q ||
        tx.learnerName.toLowerCase().includes(q) ||
        tx.invoiceNumber.toLowerCase().includes(q) ||
        tx.transactionRef.toLowerCase().includes(q)
      const matchesDate = !dateFilter || tx.paymentDate === dateFilter
      const matchesMode = modeFilter === 'all' || tx.paymentMode === modeFilter
      const matchesStatus = statusFilter === 'all' || tx.status === statusFilter
      return matchesSearch && matchesDate && matchesMode && matchesStatus
    })
  }, [payments, search, dateFilter, modeFilter, statusFilter])
  const pagination = usePagination(filteredPayments, 10)

  if (paymentsLoading || summariesLoading) {
    return <LoadingState rows={5} />
  }

  if (paymentsError || summariesError || !payments || !summaries) {
    return (
      <ErrorState
        title="Unable to load Payments & Invoices"
        message="Could not fetch payment transactions. Please retry."
        onRetry={() => {
          void refetchPayments()
          void refetchSummaries()
        }}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Payments, Installments &amp; GST Invoices
          </h2>
          <p className="text-sm text-muted-foreground">
            Track fee collections, record partial or full installments, and
            generate GST invoices.
          </p>
        </div>
        <Button
          onClick={() => {
            setDefaultEnrollmentId(undefined)
            setRecordOpen(true)
          }}
        >
          <Plus className="size-4" />
          Record Payment
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Revenue Collected"
          value={`₹${stats.totalCollected.toLocaleString('en-IN')}`}
          subtitle={`${payments.length} recorded transactions`}
          icon={IndianRupee}
          tone="success"
        />
        <StatCard
          title="Total Pending Payments"
          value={`₹${stats.totalPending.toLocaleString('en-IN')}`}
          subtitle="Outstanding learner dues"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          title="Completed Payments"
          value={stats.completedCount}
          subtitle="Full / final settlements"
          icon={CheckCircle2}
          tone="primary"
        />
        <StatCard
          title="Partial Installments"
          value={stats.partialCount}
          subtitle="Split fee payments"
          icon={CreditCard}
          tone="neutral"
        />
      </div>

      {/* Recharts Revenue & Mode Breakdown */}
      <RevenueCharts payments={payments} summaries={summaries} />

      {/* Learner Fee & Installment Progress */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Learner Fee &amp; Installment Management
          </CardTitle>
          <CardDescription>
            Course fee totals, paid installments, and remaining balances
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Learner</TableHead>
                <TableHead>Enrolled Course</TableHead>
                <TableHead>Total Fee</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summaries.map((item) => {
                const pct =
                  item.totalFee > 0
                    ? Math.round((item.paidAmount / item.totalFee) * 100)
                    : 0
                return (
                  <TableRow key={item.enrollmentId}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{item.learnerName}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.enrollmentId} · {item.installmentCount}{' '}
                          installment(s)
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">{item.courseName}</TableCell>
                    <TableCell className="font-medium whitespace-nowrap">
                      ₹{item.totalFee.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      ₹{item.paidAmount.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {item.remainingBalance > 0 ? (
                        <span className="font-medium text-amber-700 dark:text-amber-400">
                          ₹{item.remainingBalance.toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <Badge variant="success">Settled</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="w-28 space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {item.remainingBalance > 0 ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setDefaultEnrollmentId(item.enrollmentId)
                            setRecordOpen(true)
                          }}
                        >
                          Record Payment
                        </Button>
                      ) : (
                        <Badge variant="secondary">Paid in Full</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Payment History & GST Invoices */}
      <div className="space-y-4">
        <div>
          <h3 className="text-base font-semibold">
            Payment History &amp; GST Invoices
          </h3>
          <p className="text-xs text-muted-foreground">
            Filter transactions and preview or download GST invoices.
          </p>
        </div>

        <Card className="py-4">
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search learner, invoice, ref..."
                className="pl-9"
              />
            </div>

            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by payment date"
            />

            <Select
              value={modeFilter}
              onChange={(e) =>
                setModeFilter(e.target.value as PaymentMode | 'all')
              }
              aria-label="Filter by payment method"
            >
              <option value="all">All Payment Methods</option>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
            </Select>

            <Select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as PaymentRecordStatus | 'all')
              }
              aria-label="Filter by payment status"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="partial">Partial</option>
              <option value="refunded">Refunded</option>
            </Select>
          </CardContent>
        </Card>

        {filteredPayments.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            description="Adjust your filters or record a new fee payment."
          />
        ) : (
          <Card className="py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice &amp; Date</TableHead>
                  <TableHead>Learner &amp; Course</TableHead>
                  <TableHead>Installment</TableHead>
                  <TableHead>Method &amp; Ref</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">GST Invoice</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagination.paginatedItems.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-mono text-xs font-semibold">
                          {tx.invoiceNumber}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {tx.paymentDate}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{tx.learnerName}</p>
                        <p className="text-xs text-muted-foreground">
                          {tx.courseName}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">#{tx.installmentNumber}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <Badge variant="secondary" className="uppercase">
                          {tx.paymentMode.replace('_', ' ')}
                        </Badge>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {tx.transactionRef}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold whitespace-nowrap">
                      ₹{tx.amount.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          tx.status === 'completed'
                            ? 'success'
                            : tx.status === 'partial'
                              ? 'warning'
                              : 'destructive'
                        }
                        className="capitalize"
                      >
                        {tx.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setInvoiceTx(tx)}
                      >
                        <FileText className="size-3.5" />
                        Invoice
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
              <PaginationBar
                page={pagination.page}
                pageSize={pagination.pageSize}
                totalItems={pagination.totalItems}
                totalPages={pagination.totalPages}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
          </Card>
        )}
      </div>

      <RecordPaymentDialog
        open={recordOpen}
        onOpenChange={handleRecordOpenChange}
        defaultEnrollmentId={defaultEnrollmentId}
        onViewInvoice={(tx) => setInvoiceTx(tx)}
      />

      {/* Instructor Teaching Hours & Payouts */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Instructor Teaching Hours &amp; Payouts
          </CardTitle>
          <CardDescription>
            Calculated from logged lesson hours and configured instructor hourly
            rates
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Instructor</TableHead>
                <TableHead>Hourly Rate</TableHead>
                <TableHead>Hours Taught</TableHead>
                <TableHead className="text-right">Estimated Payout</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {instructors
                .filter((i) => i.status === 'active')
                .map((inst) => {
                  const instMins = lessons
                    .filter(
                      (l) =>
                        l.instructorId === inst.id && l.status !== 'cancelled'
                    )
                    .reduce((s, l) => s + l.durationMinutes, 0)
                  const hours = Number((instMins / 60).toFixed(2))
                  const payout = Math.round(hours * inst.hourlyRate)
                  return (
                    <TableRow key={inst.id}>
                      <TableCell className="font-medium">{inst.name}</TableCell>
                      <TableCell>₹{inst.hourlyRate}/hr</TableCell>
                      <TableCell>{hours} hrs</TableCell>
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

      <GstInvoiceDialog
        transaction={invoiceTx}
        onOpenChange={(open) => {
          if (!open) setInvoiceTx(null)
        }}
      />
    </div>
  )
}


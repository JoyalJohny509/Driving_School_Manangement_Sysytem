import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileCheck2,
  Search,
  ShieldAlert,
  X,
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
import { LicenceDetailDialog } from '../components/LicenceDetailDialog'
import { RtoTestBookingDialog } from '../components/RtoTestBookingDialog'
import { StatCard } from '../components/StatCard'
import {
  useLicences,
  useUpdateRtoTestStatus,
} from '../hooks/useOfficeQueries'
import type {
  ComputedLicenceState,
  LicenceRecord,
  RtoTestStatus,
} from '../licenceTypes'
import { evaluateLicenceEligibility } from '../utils/licenceEligibility'

export function LicenceManagementPage() {
  const { data: licences, isLoading, isError, refetch } = useLicences()
  const updateTestStatus = useUpdateRtoTestStatus()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ComputedLicenceState | 'all'>(
    'all'
  )
  const [dismissedAlerts, setDismissedAlerts] = useState<string[]>([])

  const [detailId, setDetailId] = useState<string | null>(null)
  const [bookingState, setBookingState] = useState<{
    record: LicenceRecord
    isRetest: boolean
  } | null>(null)

  const enriched = useMemo(() => {
    if (!licences) return []
    return licences.map((record) => ({
      record,
      eligibility: evaluateLicenceEligibility(record),
    }))
  }, [licences])

  const stats = useMemo(() => {
    const withLicence = enriched.filter(
      (x) => x.eligibility.state !== 'pending_issue'
    ).length
    const pending = enriched.filter(
      (x) => x.eligibility.state === 'pending_issue'
    ).length
    const eligible = enriched.filter(
      (x) => x.eligibility.isEligibleForTest
    ).length
    const expired = enriched.filter((x) => x.eligibility.isExpired).length
    return { withLicence, pending, eligible, expired }
  }, [enriched])

  const notifications = useMemo(() => {
    const items: Array<{
      id: string
      kind: 'expiry' | 'eligible'
      title: string
      description: string
      record: LicenceRecord
    }> = []

    for (const { record, eligibility } of enriched) {
      if (eligibility.isExpired) {
        items.push({
          id: `exp-${record.id}`,
          kind: 'expiry',
          title: `Licence expired: ${record.learnerName}`,
          description: `${record.licenceNumber} expired on ${record.expiryDate}. Renewal required before booking RTO test.`,
          record,
        })
      } else if (
        eligibility.isExpiringSoon &&
        eligibility.daysUntilExpiry !== null
      ) {
        items.push({
          id: `soon-${record.id}`,
          kind: 'expiry',
          title: `Upcoming expiry: ${record.learnerName}`,
          description: `${record.licenceNumber} expires in ${eligibility.daysUntilExpiry} days (${record.expiryDate}).`,
          record,
        })
      }

      const hasPendingOrPassed = record.rtoTests.some(
        (t) => t.status === 'pending' || t.status === 'passed'
      )
      if (eligibility.isEligibleForTest && !hasPendingOrPassed) {
        items.push({
          id: `elig-${record.id}`,
          kind: 'eligible',
          title: `Eligible for driving test: ${record.learnerName}`,
          description: `Completed 30-day waiting period (${eligibility.daysSinceIssue} days since issue). Ready for RTO slot booking.`,
          record,
        })
      }
    }

    return items.filter((n) => !dismissedAlerts.includes(n.id))
  }, [enriched, dismissedAlerts])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return enriched.filter(({ record, eligibility }) => {
      const matchesSearch =
        !q ||
        record.learnerName.toLowerCase().includes(q) ||
        record.learnerId.toLowerCase().includes(q) ||
        record.licenceNumber.toLowerCase().includes(q)
      const matchesStatus =
        statusFilter === 'all' || eligibility.state === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [enriched, search, statusFilter])
  const pagination = usePagination(filtered, 10)

  const allRtoTests = useMemo(() => {
    return enriched.flatMap(({ record, eligibility }) =>
      record.rtoTests.map((test) => ({
        test,
        record,
        eligibility,
      }))
    )
  }, [enriched])

  const selectedDetailRecord = useMemo(
    () => licences?.find((l) => l.id === detailId) ?? null,
    [licences, detailId]
  )

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !licences) {
    return (
      <ErrorState
        title="Unable to load Licence Management"
        message="Could not fetch learner licence records. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Licence &amp; RTO Test Management
        </h2>
        <p className="text-sm text-muted-foreground">
          Track learner licences, 30-day test eligibility, 6-month validity, and
          RTO driving test bookings.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Learners With Licences"
          value={stats.withLicence}
          subtitle="LL or Permanent DL issued"
          icon={FileCheck2}
          tone="primary"
        />
        <StatCard
          title="Pending Licences"
          value={stats.pending}
          subtitle="Awaiting LL issuance"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          title="Eligible for Driving Test"
          value={stats.eligible}
          subtitle="30+ days from issue date"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="Expired Licences"
          value={stats.expired}
          subtitle="Past 6-month validity"
          icon={AlertTriangle}
          tone="warning"
        />
      </div>

      {/* Notifications / Alerts */}
      {notifications.length > 0 && (
        <Card className="border-amber-200/80 bg-amber-50/40 py-4 dark:border-amber-900/60 dark:bg-amber-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Bell className="size-4 text-amber-600" />
              Licence &amp; Eligibility Alerts ({notifications.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {notifications.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  {alert.kind === 'expiry' ? (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  )}
                  <div>
                    <p className="font-semibold">{alert.title}</p>
                    <p className="text-muted-foreground">{alert.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {alert.kind === 'eligible' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setBookingState({
                          record: alert.record,
                          isRetest: alert.record.rtoTests.some(
                            (t) => t.status === 'failed'
                          ),
                        })
                      }
                    >
                      Book RTO Test
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    onClick={() =>
                      setDismissedAlerts((prev) => [...prev, alert.id])
                    }
                    aria-label="Dismiss alert"
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Search & Filter */}
      <Card className="py-4">
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by learner name, ID, or licence number..."
              className="pl-9"
            />
          </div>

          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ComputedLicenceState | 'all')
            }
            aria-label="Filter by licence status"
          >
            <option value="all">All Licence Statuses</option>
            <option value="eligible">Eligible for Driving Test</option>
            <option value="waiting_30_days">Waiting (30-Day Period)</option>
            <option value="pending_issue">Pending Issuance</option>
            <option value="expired">Expired</option>
            <option value="permanent">Permanent DL</option>
          </Select>
        </CardContent>
      </Card>

      {/* Licence Records Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching licence records"
          description="Try clearing your search or status filter."
        />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Learner</TableHead>
                <TableHead>Licence Number</TableHead>
                <TableHead>Issue &amp; Expiry</TableHead>
                <TableHead>Validity &amp; Test Eligibility</TableHead>
                <TableHead>Document</TableHead>
                <TableHead>Latest RTO Test</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.paginatedItems.map(({ record, eligibility }) => {
                const latestTest = record.rtoTests[0]
                return (
                  <TableRow key={record.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{record.learnerName}</p>
                        <p className="text-xs text-muted-foreground">
                          {record.learnerId} · {record.vehiclePreference}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {record.licenceNumber || '—'}
                    </TableCell>
                    <TableCell className="text-xs">
                      {record.issueDate ? (
                        <div className="space-y-0.5">
                          <p>Issued: {record.issueDate}</p>
                          <p className="text-muted-foreground">
                            Expires: {record.expiryDate}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          Not issued
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      {eligibility.state === 'eligible' ? (
                        <div className="space-y-1">
                          <Badge variant="success">Valid · Test Eligible</Badge>
                          {eligibility.isExpiringSoon && (
                            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              Expires in {eligibility.daysUntilExpiry}d
                            </p>
                          )}
                        </div>
                      ) : eligibility.state === 'waiting_30_days' ? (
                        <div className="space-y-1">
                          <Badge variant="warning">
                            Valid · {eligibility.remainingWaitingDays}d wait left
                          </Badge>
                          <p className="text-[11px] text-muted-foreground">
                            {eligibility.daysSinceIssue}/30 days elapsed
                          </p>
                        </div>
                      ) : eligibility.state === 'expired' ? (
                        <Badge variant="destructive">Expired</Badge>
                      ) : eligibility.state === 'permanent' ? (
                        <Badge variant="secondary">Permanent DL</Badge>
                      ) : (
                        <Badge variant="outline">Pending Licence</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          record.documentVerification === 'verified'
                            ? 'success'
                            : record.documentVerification === 'rejected'
                              ? 'destructive'
                              : 'warning'
                        }
                        className="capitalize"
                      >
                        {record.documentVerification}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {latestTest ? (
                        <div className="space-y-0.5 text-xs">
                          <Badge
                            variant={
                              latestTest.status === 'passed'
                                ? 'success'
                                : latestTest.status === 'failed'
                                  ? 'destructive'
                                  : 'warning'
                            }
                            className="capitalize"
                          >
                            {latestTest.status} (#{latestTest.attemptNumber})
                          </Badge>
                          <p className="text-muted-foreground">
                            {latestTest.testDate}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Not booked
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {eligibility.isEligibleForTest && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setBookingState({
                                record,
                                isRetest: latestTest?.status === 'failed',
                              })
                            }
                          >
                            <CalendarPlus className="size-3.5" />
                            {latestTest?.status === 'failed'
                              ? 'Retest'
                              : 'Book RTO'}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDetailId(record.id)}
                        >
                          Manage
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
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

      {/* RTO Test History Overview */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">RTO Driving Test History</CardTitle>
              <CardDescription>
                All scheduled, passed, and failed RTO test attempts across
                learners
              </CardDescription>
            </div>
            <Badge variant="outline" className="gap-1">
              <ShieldAlert className="size-3" />
              Backend enforces final RTO eligibility
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {allRtoTests.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No RTO test bookings recorded yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {allRtoTests.map(({ test, record, eligibility }) => (
                <div
                  key={test.id}
                  className="flex flex-col gap-2 rounded-lg border p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{record.learnerName}</span>
                      <Badge variant="outline">
                        Attempt #{test.attemptNumber}
                      </Badge>
                      <span>{test.testDate}</span>
                      <Badge variant="secondary">{test.timeSlot}</Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {test.rtoLocation} · Ref: {test.bookingReference}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={test.status}
                      aria-label={`Update RTO test status for ${record.learnerName}`}
                      className="h-7 w-28 text-xs"
                      onChange={(e) =>
                        updateTestStatus.mutate({
                          licenceId: record.id,
                          testId: test.id,
                          status: e.target.value as RtoTestStatus,
                        })
                      }
                    >
                      <option value="pending">Pending</option>
                      <option value="passed">Passed</option>
                      <option value="failed">Failed</option>
                    </Select>
                    {test.status === 'failed' && eligibility.isEligibleForTest && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setBookingState({ record, isRetest: true })
                        }
                      >
                        Schedule Retest
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialogs */}
      <LicenceDetailDialog
        record={selectedDetailRecord}
        onOpenChange={(open) => {
          if (!open) setDetailId(null)
        }}
        onBookRtoTest={(record, isRetest = false) => {
          setDetailId(null)
          setBookingState({ record, isRetest })
        }}
      />

      <RtoTestBookingDialog
        record={bookingState?.record ?? null}
        isRetest={bookingState?.isRetest ?? false}
        onOpenChange={(open) => {
          if (!open) setBookingState(null)
        }}
      />
    </div>
  )
}


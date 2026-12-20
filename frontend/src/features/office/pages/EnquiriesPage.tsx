import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Plus, Search } from 'lucide-react'
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { EnquiryFormDialog } from '../components/EnquiryFormDialog'
import {
  EnquirySourceBadge,
  EnquiryStatusBadge,
  LicenceStatusBadge,
} from '../components/StatusBadges'
import {
  useEnquiries,
  useUpdateEnquiryStatus,
} from '../hooks/useOfficeQueries'
import type { EnquirySource, EnquiryStatus, VehiclePreference } from '../types'

export function EnquiriesPage() {
  const navigate = useNavigate()
  const { data: enquiries, isLoading, isError, refetch } = useEnquiries()
  const updateStatus = useUpdateEnquiryStatus()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<EnquiryStatus | 'all'>('all')
  const [sourceFilter, setSourceFilter] = useState<EnquirySource | 'all'>('all')
  const [vehicleFilter, setVehicleFilter] = useState<VehiclePreference | 'all'>('all')

  const [addOpen, setAddOpen] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    if (!enquiries) return []
    const q = search.trim().toLowerCase()
    return enquiries.filter((item) => {
      const matchesSearch =
        !q ||
        item.learnerName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.preferredPickupLocation.toLowerCase().includes(q)
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter
      const matchesSource =
        sourceFilter === 'all' || item.source === sourceFilter
      const matchesVehicle =
        vehicleFilter === 'all' || item.preferredVehicle === vehicleFilter
      return matchesSearch && matchesStatus && matchesSource && matchesVehicle
    })
  }, [enquiries, search, statusFilter, sourceFilter, vehicleFilter])
  const pagination = usePagination(filtered, 10)

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !enquiries) {
    return (
      <ErrorState
        title="Unable to load enquiries"
        message="Could not fetch enquiry records. Please try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Enquiry Management
          </h2>
          <p className="text-sm text-muted-foreground">
            Track leads across walk-ins, phone, and WhatsApp, and convert directly
            to learner enrolments.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="size-4" />
          Add Enquiry
        </Button>
      </div>

      {statusError && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
          {statusError}
        </div>
      )}

      {/* Search & Filters */}
      <Card className="py-4">
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, pickup..."
              className="pl-9"
            />
          </div>

          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as EnquiryStatus | 'all')
            }
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="trial">Trial</option>
            <option value="converted">Converted</option>
            <option value="lost">Lost</option>
          </Select>

          <Select
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as EnquirySource | 'all')
            }
            aria-label="Filter by source"
          >
            <option value="all">All Sources</option>
            <option value="walk-in">Walk-in</option>
            <option value="phone">Phone</option>
            <option value="whatsapp">WhatsApp</option>
          </Select>

          <Select
            value={vehicleFilter}
            onChange={(e) =>
              setVehicleFilter(e.target.value as VehiclePreference | 'all')
            }
            aria-label="Filter by vehicle"
          >
            <option value="all">All Vehicles</option>
            <option value="car">Car</option>
            <option value="two-wheeler">Two-Wheeler</option>
          </Select>
        </CardContent>
      </Card>

      {/* Enquiry List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching enquiries"
          description="Try clearing your filters or add a new learner enquiry."
          action={
            <Button variant="outline" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              Add Enquiry
            </Button>
          }
        />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name &amp; Phone</TableHead>
                <TableHead>Vehicle &amp; Has LL?</TableHead>
                <TableHead>Time &amp; Pick-up Area</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Trial?</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.paginatedItems.map((enq) => (
                <TableRow key={enq.id}>
                  <TableCell>
                    <div className="space-y-0.5">
                      <p className="font-medium">{enq.learnerName}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {enq.phone}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1.5">
                      <Badge variant="outline" className="capitalize">
                        {enq.preferredVehicle === 'two-wheeler'
                          ? 'Scooter'
                          : 'Car'}
                      </Badge>
                      <LicenceStatusBadge status={enq.licenceStatus} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      <p className="font-medium text-foreground">
                        {enq.preferredPickupTime}
                      </p>
                      <p className="text-muted-foreground">
                        {enq.preferredPickupLocation}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <EnquirySourceBadge source={enq.source} />
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        enq.trialRequested || enq.status === 'trial'
                          ? 'success'
                          : 'secondary'
                      }
                    >
                      {enq.trialRequested || enq.status === 'trial'
                        ? 'Yes'
                        : 'No'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <EnquiryStatusBadge status={enq.status} />
                      {enq.status !== 'converted' && (
                        <Select
                          value={enq.status}
                          aria-label={`Change status for ${enq.learnerName}`}
                          className="h-7 w-28 text-xs"
                          disabled={updateStatus.isPending}
                          onChange={(e) => {
                            const nextStatus = e.target.value as EnquiryStatus
                            setStatusError(null)
                            updateStatus.mutate(
                              {
                                enquiryId: enq.id,
                                status: nextStatus,
                              },
                              {
                                onError: (err) => {
                                  setStatusError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Failed to update enquiry status.'
                                  )
                                },
                              }
                            )
                          }}
                        >
                          <option value="new">New</option>
                          <option value="contacted">Contacted</option>
                          <option value="trial">Trial</option>
                          <option value="lost">Lost</option>
                        </Select>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    {enq.status === 'converted' && enq.convertedLearnerId ? (
                      <Button size="sm" variant="ghost" asChild>
                        <Link to={`/office/learners/${enq.convertedLearnerId}`}>
                          Profile
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={enq.status === 'lost'}
                        onClick={() =>
                          navigate(`/office/learners?fromLead=${encodeURIComponent(enq.id)}`)
                        }
                      >
                        Convert to Learner
                      </Button>
                    )}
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

      <EnquiryFormDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  )
}


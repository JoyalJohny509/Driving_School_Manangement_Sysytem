import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Plus, Search } from 'lucide-react'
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
import { LearnerFormDialog } from '../components/LearnerFormDialog'
import {
  EnquirySourceBadge,
  EnquiryStatusBadge,
  LicenceStatusBadge,
} from '../components/StatusBadges'
import {
  useEnquiries,
  useUpdateEnquiryStatus,
} from '../hooks/useOfficeQueries'
import type { Enquiry, EnquirySource, EnquiryStatus, VehiclePreference } from '../types'

export function EnquiriesPage() {
  const navigate = useNavigate()
  const { data: enquiries, isLoading, isError, refetch } = useEnquiries()
  const updateStatus = useUpdateEnquiryStatus()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<EnquiryStatus | 'all'>('all')
  const [sourceFilter, setSourceFilter] = useState<EnquirySource | 'all'>('all')
  const [vehicleFilter, setVehicleFilter] = useState<VehiclePreference | 'all'>('all')

  const [addOpen, setAddOpen] = useState(false)
  const [convertTarget, setConvertTarget] = useState<Enquiry | null>(null)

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
                <TableHead>Learner</TableHead>
                <TableHead>Vehicle &amp; Licence</TableHead>
                <TableHead>Pickup &amp; Course</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((enq) => (
                <TableRow key={enq.id}>
                  <TableCell>
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-medium">{enq.learnerName}</p>
                        <span className="text-xs text-muted-foreground">
                          ({enq.age}y)
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {enq.phone}
                      </p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {enq.needsWomanInstructor && (
                          <Badge variant="secondary" className="text-[10px]">
                            Woman Instructor
                          </Badge>
                        )}
                        {enq.trialLessonRequested && (
                          <Badge variant="warning" className="text-[10px]">
                            Trial Requested
                          </Badge>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1.5">
                      <Badge variant="outline" className="capitalize">
                        {enq.preferredVehicle}
                      </Badge>
                      <LicenceStatusBadge status={enq.licenceStatus} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      <p className="font-medium text-foreground">
                        {enq.courseInterest}
                      </p>
                      <p className="text-muted-foreground">
                        {enq.preferredPickupLocation} · {enq.preferredPickupTime}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <EnquirySourceBadge source={enq.source} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <EnquiryStatusBadge status={enq.status} />
                      {enq.status !== 'converted' && (
                        <Select
                          value={enq.status}
                          aria-label={`Change status for ${enq.learnerName}`}
                          className="h-7 w-28 text-xs"
                          onChange={(e) =>
                            updateStatus.mutate({
                              enquiryId: enq.id,
                              status: e.target.value as EnquiryStatus,
                            })
                          }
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
                        onClick={() => setConvertTarget(enq)}
                      >
                        Convert to Enrolment
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <EnquiryFormDialog open={addOpen} onOpenChange={setAddOpen} />

      <LearnerFormDialog
        open={Boolean(convertTarget)}
        onOpenChange={(open) => {
          if (!open) setConvertTarget(null)
        }}
        sourceEnquiry={convertTarget}
        onConverted={(learner) => {
          navigate(`/office/learners/${learner.id}`)
        }}
      />
    </div>
  )
}


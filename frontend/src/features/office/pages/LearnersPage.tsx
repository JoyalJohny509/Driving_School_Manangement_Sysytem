import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Plus, Search } from 'lucide-react'
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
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
import { LearnerFormDialog } from '../components/LearnerFormDialog'
import {
  LearnerStatusBadge,
  LicenceStatusBadge,
} from '../components/StatusBadges'
import { useEnquiries, useLearners } from '../hooks/useOfficeQueries'
import type { Enquiry, LearnerStatus, VehiclePreference } from '../types'

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function LearnersPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: learners, isLoading, isError, refetch } = useLearners()
  const { data: enquiries = [] } = useEnquiries()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<LearnerStatus | 'all'>('all')
  const [vehicleFilter, setVehicleFilter] = useState<VehiclePreference | 'all'>('all')
  const [addOpen, setAddOpen] = useState(false)
  const [sourceEnquiry, setSourceEnquiry] = useState<Enquiry | null>(null)

  const fromLeadId = searchParams.get('fromLead')

  useEffect(() => {
    if (!fromLeadId || enquiries.length === 0) return
    const matched = enquiries.find((e) => e.id === fromLeadId)
    if (matched) {
      setSourceEnquiry(matched)
      setAddOpen(true)
    }
  }, [fromLeadId, enquiries])

  const handleDialogOpenChange = (open: boolean) => {
    setAddOpen(open)
    if (!open) {
      setSourceEnquiry(null)
      if (fromLeadId) {
        const next = new URLSearchParams(searchParams)
        next.delete('fromLead')
        setSearchParams(next, { replace: true })
      }
    }
  }

  const filtered = useMemo(() => {
    if (!learners) return []
    const q = search.trim().toLowerCase()
    return learners.filter((learner) => {
      const matchesSearch =
        !q ||
        learner.fullName.toLowerCase().includes(q) ||
        learner.phone.toLowerCase().includes(q) ||
        learner.email.toLowerCase().includes(q) ||
        (learner.licenceNumber?.toLowerCase().includes(q) ?? false)
      const matchesStatus =
        statusFilter === 'all' || learner.status === statusFilter
      const matchesVehicle =
        vehicleFilter === 'all' || learner.vehiclePreference === vehicleFilter
      return matchesSearch && matchesStatus && matchesVehicle
    })
  }, [learners, search, statusFilter, vehicleFilter])
  const pagination = usePagination(filtered, 10)

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !learners) {
    return (
      <ErrorState
        title="Unable to load learners"
        message="Could not fetch learner records. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Learner Management
          </h2>
          <p className="text-sm text-muted-foreground">
            Search enrolled learners, verify licence status, and inspect lesson
            progress.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="size-4" />
          Add Learner
        </Button>
      </div>

      {/* Search & Filters */}
      <Card className="py-4">
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email, licence..."
              className="pl-9"
            />
          </div>

          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as LearnerStatus | 'all')
            }
            aria-label="Filter by learner status"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="paused">Paused</option>
          </Select>

          <Select
            value={vehicleFilter}
            onChange={(e) =>
              setVehicleFilter(e.target.value as VehiclePreference | 'all')
            }
            aria-label="Filter by vehicle preference"
          >
            <option value="all">All Vehicles</option>
            <option value="car">Car</option>
            <option value="two-wheeler">Two-Wheeler</option>
          </Select>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title="No learners found"
          description="Adjust your search criteria or register a new learner."
          action={
            <Button variant="outline" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              Add Learner
            </Button>
          }
        />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Learner</TableHead>
                <TableHead>Course &amp; Vehicle</TableHead>
                <TableHead>Licence</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Pending Fee</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Profile</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.paginatedItems.map((learner) => {
                const progressPct = Math.round(
                  (learner.completedLessons / learner.totalLessons) * 100
                )
                return (
                  <TableRow key={learner.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="size-9">
                          <AvatarFallback className="bg-primary/10 text-primary">
                            {getInitials(learner.fullName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <Link
                            to={`/office/learners/${learner.id}`}
                            className="font-medium hover:text-primary hover:underline"
                          >
                            {learner.fullName}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {learner.phone}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <p className="text-xs font-medium">
                          {learner.enrolledCourse}
                        </p>
                        <Badge variant="outline" className="capitalize">
                          {learner.vehiclePreference}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <LicenceStatusBadge status={learner.licenceStatus} />
                        {learner.licenceNumber && (
                          <p className="text-xs text-muted-foreground">
                            {learner.licenceNumber}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="w-32 space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>
                            {learner.completedLessons}/{learner.totalLessons}
                          </span>
                          <span className="text-muted-foreground">
                            {progressPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {learner.pendingAmount > 0 ? (
                        <span className="text-sm font-medium text-amber-700 dark:text-amber-400">
                          ₹{learner.pendingAmount.toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <Badge variant="success">Paid</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <LearnerStatusBadge status={learner.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" asChild>
                        <Link to={`/office/learners/${learner.id}`}>
                          Open
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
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

      <LearnerFormDialog
        open={addOpen}
        onOpenChange={handleDialogOpenChange}
        sourceEnquiry={sourceEnquiry}
        onConverted={(created) =>
          navigate(`/office/enrollments?learnerId=${encodeURIComponent(created.id)}`)
        }
      />
    </div>
  )
}


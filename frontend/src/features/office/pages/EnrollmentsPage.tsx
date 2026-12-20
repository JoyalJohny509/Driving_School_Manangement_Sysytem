import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, PenTool, Plus, Search } from 'lucide-react'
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
import { EnrollmentDetailDialog } from '../components/EnrollmentDetailDialog'
import { EnrollmentFormDialog } from '../components/EnrollmentFormDialog'
import { EnrollmentStatusBadge } from '../components/StatusBadges'
import type { EnrollmentStatus } from '../enrollmentTypes'
import { useCourses, useEnrollments } from '../hooks/useOfficeQueries'

export function EnrollmentsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: enrollments, isLoading, isError, refetch } = useEnrollments()
  const { data: courses = [] } = useCourses()

  const [search, setSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<EnrollmentStatus | 'all'>(
    'all'
  )

  const [createOpen, setCreateOpen] = useState(false)
  const [defaultLearnerId, setDefaultLearnerId] = useState<string | undefined>(
    undefined
  )
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const learnerIdParam = searchParams.get('learnerId')

  useEffect(() => {
    if (!learnerIdParam) return
    setDefaultLearnerId(learnerIdParam)
    setCreateOpen(true)
  }, [learnerIdParam])

  const handleCreateOpenChange = (open: boolean) => {
    setCreateOpen(open)
    if (!open) {
      setDefaultLearnerId(undefined)
      if (learnerIdParam) {
        const next = new URLSearchParams(searchParams)
        next.delete('learnerId')
        setSearchParams(next, { replace: true })
      }
    }
  }

  const filtered = useMemo(() => {
    if (!enrollments) return []
    const q = search.trim().toLowerCase()
    return enrollments.filter((item) => {
      const matchesSearch =
        !q ||
        item.learnerName.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.courseName.toLowerCase().includes(q) ||
        item.learnerPhone.toLowerCase().includes(q)
      const matchesCourse =
        courseFilter === 'all' || item.courseId === courseFilter
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter
      return matchesSearch && matchesCourse && matchesStatus
    })
  }, [enrollments, search, courseFilter, statusFilter])
  const pagination = usePagination(filtered, 10)

  const selectedEnrollment = useMemo(
    () => enrollments?.find((e) => e.id === selectedId) ?? null,
    [enrollments, selectedId]
  )

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !enrollments) {
    return (
      <ErrorState
        title="Unable to load enrollments"
        message="Could not fetch course enrollments. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Enrollments &amp; Digital Signatures
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage course enrollments, fee balances, learner documents, and
            signed agreements.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" />
          New Enrollment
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
              placeholder="Search learner, ID, course..."
              className="pl-9"
            />
          </div>

          <Select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Filter by course"
          >
            <option value="all">All Courses</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.name}
              </option>
            ))}
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as EnrollmentStatus | 'all')
            }
            aria-label="Filter by enrollment status"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_documents">Pending Documents</option>
            <option value="pending_payment">Pending Payment</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </CardContent>
      </Card>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No enrollments match your filters"
          description="Try adjusting your search or create a new course enrollment."
          action={
            <Button variant="outline" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              New Enrollment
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
                <TableHead>Enrolled Date</TableHead>
                <TableHead>Total Fee</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Signature</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.paginatedItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="space-y-0.5">
                      <p className="font-medium">{item.learnerName}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.id} · {item.learnerPhone}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <p className="text-xs font-medium">{item.courseName}</p>
                      <Badge variant="outline" className="capitalize">
                        {item.vehicleType}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {item.enrollmentDate}
                  </TableCell>
                  <TableCell className="font-medium whitespace-nowrap">
                    ₹{item.totalFee.toLocaleString('en-IN')}
                  </TableCell>
                  <TableCell className="text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    ₹{item.paidAmount.toLocaleString('en-IN')}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {item.balance > 0 ? (
                      <span className="font-medium text-amber-700 dark:text-amber-400">
                        ₹{item.balance.toLocaleString('en-IN')}
                      </span>
                    ) : (
                      <Badge variant="success">Settled</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {item.signatureDataUrl ? (
                      <Badge variant="success" className="gap-1">
                        <PenTool className="size-3" />
                        Signed
                      </Badge>
                    ) : (
                      <Badge variant="outline">Pending</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <EnrollmentStatusBadge status={item.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelectedId(item.id)}
                    >
                      <Eye className="size-3.5" />
                      View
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

      <EnrollmentFormDialog
        open={createOpen}
        onOpenChange={handleCreateOpenChange}
        defaultLearnerId={defaultLearnerId}
        onCreated={(created) =>
          navigate(
            `/office/schedule?enrollmentId=${encodeURIComponent(created.id)}`
          )
        }
      />
      <EnrollmentDetailDialog
        enrollment={selectedEnrollment}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null)
        }}
      />
    </div>
  )
}


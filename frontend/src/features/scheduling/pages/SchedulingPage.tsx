import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Calendar,
  CalendarDays,
  Clock,
  CreditCard,
  MapPin,
  Moon,
  Plus,
  Sun,
  Sunrise,
  XCircle,
} from 'lucide-react'
import type { TimeOfDayPreset } from '@/components/three/BookingStage3D'
import { Skeleton } from '@/components/ui/skeleton'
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
import type { Enrollment } from '@/features/office/enrollmentTypes'
import { useEnrollments } from '@/features/office/hooks/useOfficeQueries'
import { LessonFormDialog } from '../components/LessonFormDialog'
import {
  useInstructors,
  useScheduledLessons,
  useUpdateLessonStatus,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import type { ScheduledLesson, ScheduledLessonStatus } from '../types'
import { formatTimeRange } from '../utils/conflictDetection'

const BookingStage3D = lazy(
  () => import('@/components/three/BookingStage3D')
)

const DEFAULT_DATE = new Date().toISOString().split('T')[0]

function getWeekDates(anchorDate: string): string[] {
  const [y, m, d] = anchorDate.split('-').map(Number)
  const base = y && m && d ? new Date(y, m - 1, d) : new Date(2026, 11, 19)
  const day = base.getDay()
  const mondayOffset = day === 0 ? -6 : 1 - day
  const monday = new Date(base)
  monday.setDate(base.getDate() + mondayOffset)

  return Array.from({ length: 7 }).map((_, idx) => {
    const dt = new Date(monday)
    dt.setDate(monday.getDate() + idx)
    const yy = dt.getFullYear()
    const mm = String(dt.getMonth() + 1).padStart(2, '0')
    const dd = String(dt.getDate()).padStart(2, '0')
    return `${yy}-${mm}-${dd}`
  })
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const STATUS_BADGE_MAP: Record<
  ScheduledLessonStatus,
  {
    label: string
    variant: 'default' | 'warning' | 'success' | 'destructive'
    borderClass: string
  }
> = {
  scheduled: {
    label: 'Scheduled',
    variant: 'default',
    borderClass: 'border-l-4 border-l-primary',
  },
  in_progress: {
    label: 'In Progress',
    variant: 'warning',
    borderClass: 'border-l-4 border-l-status-warning',
  },
  completed: {
    label: 'Completed',
    variant: 'success',
    borderClass: 'border-l-4 border-l-status-ready',
  },
  cancelled: {
    label: 'Cancelled',
    variant: 'destructive',
    borderClass: 'border-l-4 border-l-status-conflict',
  },
}

export function SchedulingPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: lessons, isLoading, isError, refetch } = useScheduledLessons()
  const { data: instructors = [] } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
  const { data: enrollments = [] } = useEnrollments()
  const updateStatus = useUpdateLessonStatus()

  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily')
  const [selectedDate, setSelectedDate] = useState(DEFAULT_DATE)
  const [instructorFilter, setInstructorFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<
    ScheduledLessonStatus | 'all'
  >('all')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [rescheduleTarget, setRescheduleTarget] =
    useState<ScheduledLesson | null>(null)
  const [handoffEnrollment, setHandoffEnrollment] =
    useState<Enrollment | null>(null)
  const [stageVehicle, setStageVehicle] = useState<'car' | 'scooter'>('car')
  const [stageTime, setStageTime] = useState<TimeOfDayPreset>('midday')
  const [stageHomePickup, setStageHomePickup] = useState(true)
  const [simulateConflict, setSimulateConflict] = useState(false)

  const enrollmentIdParam = searchParams.get('enrollmentId')

  useEffect(() => {
    if (!enrollmentIdParam || enrollments.length === 0) return
    const matched = enrollments.find((e) => e.id === enrollmentIdParam)
    if (matched) {
      setRescheduleTarget(null)
      setHandoffEnrollment(matched)
      setDialogOpen(true)
    }
  }, [enrollmentIdParam, enrollments])

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open)
    if (!open) {
      setHandoffEnrollment(null)
      if (enrollmentIdParam) {
        const next = new URLSearchParams(searchParams)
        next.delete('enrollmentId')
        setSearchParams(next, { replace: true })
      }
    }
  }

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate])

  const filteredLessons = useMemo(() => {
    if (!lessons) return []
    return lessons
      .filter((l) => {
        const matchesInst =
          instructorFilter === 'all' || l.instructorId === instructorFilter
        const matchesVeh =
          vehicleFilter === 'all' || l.vehicleId === vehicleFilter
        const matchesStatus =
          statusFilter === 'all' || l.status === statusFilter
        const matchesDate =
          viewMode === 'daily'
            ? l.date === selectedDate
            : weekDates.includes(l.date)
        return matchesInst && matchesVeh && matchesStatus && matchesDate
      })
      .sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
      )
  }, [
    lessons,
    instructorFilter,
    vehicleFilter,
    statusFilter,
    viewMode,
    selectedDate,
    weekDates,
  ])

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !lessons) {
    return (
      <ErrorState
        title="Unable to load schedule"
        message="Could not fetch lesson schedule. Please retry."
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
            Lesson Scheduling &amp; Calendar
          </h2>
          <p className="text-sm text-muted-foreground">
            Schedule car (45m), scooter (30m), and refresher lessons with
            automatic double-booking prevention.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-card p-1">
            <Button
              size="sm"
              variant={viewMode === 'daily' ? 'default' : 'ghost'}
              onClick={() => setViewMode('daily')}
            >
              <Calendar className="size-3.5" />
              Daily
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'weekly' ? 'default' : 'ghost'}
              onClick={() => setViewMode('weekly')}
            >
              <CalendarDays className="size-3.5" />
              Weekly
            </Button>
          </div>
          <Button
            onClick={() => {
              setRescheduleTarget(null)
              setDialogOpen(true)
            }}
          >
            <Plus className="size-4" />
            Schedule Lesson
          </Button>
        </div>
      </div>

      {/* Floating Uber-style 3D Booking Stage Preview */}
      <Card className="overflow-hidden py-0">
        <div className="grid gap-0 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-4 p-5 lg:col-span-5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Live Dispatch Stage
              </p>
              <h3 className="text-lg font-bold">
                Preview slot lighting &amp; conflict alerts
              </h3>
              <p className="text-xs text-muted-foreground">
                Switch vehicle type, IST time-of-day band, or preview the red
                hazard feedback triggered by a Postgres 409 SLOT_TAKEN error.
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Vehicle Type
                </p>
                <div className="inline-flex rounded-full border bg-muted/50 p-1">
                  {(['car', 'scooter'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setStageVehicle(type)}
                      className={`rounded-full px-4 py-1 text-xs font-semibold capitalize transition-colors ${
                        stageVehicle === type
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {type === 'car' ? 'Car (45m)' : 'Scooter (30m)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Time of Day (IST)
                </p>
                <div className="inline-flex flex-wrap gap-1 rounded-full border bg-muted/50 p-1">
                  {(
                    [
                      { id: 'morning', label: '6–9 AM', icon: Sunrise },
                      { id: 'midday', label: 'Midday', icon: Sun },
                      { id: 'evening', label: '6–8 PM', icon: Moon },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStageTime(id)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        stageTime === id
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Icon className="size-3" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={stageHomePickup ? 'default' : 'outline'}
                  className={
                    stageHomePickup
                      ? 'bg-accent-blue text-white hover:bg-accent-blue/90'
                      : ''
                  }
                  onClick={() => setStageHomePickup((v) => !v)}
                >
                  {stageHomePickup ? 'Home Pick-up: ON' : 'Home Pick-up: OFF'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={simulateConflict ? 'destructive' : 'outline'}
                  onClick={() => setSimulateConflict((v) => !v)}
                >
                  {simulateConflict
                    ? 'Clear 409 Conflict'
                    : 'Test 409 SLOT_TAKEN'}
                </Button>
              </div>
            </div>
          </div>

          <div className="border-t p-3 lg:col-span-7 lg:border-t-0 lg:border-l">
            <Suspense
              fallback={<Skeleton className="h-[260px] w-full rounded-2xl" />}
            >
              <BookingStage3D
                compact
                vehicleType={stageVehicle}
                timeOfDay={stageTime}
                homePickup={stageHomePickup}
                conflict={simulateConflict}
              />
            </Suspense>
          </div>
        </div>
      </Card>

      {/* Filters */}
      <Card className="py-4">
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Select date"
          />

          <Select
            value={instructorFilter}
            onChange={(e) => setInstructorFilter(e.target.value)}
            aria-label="Filter by instructor"
          >
            <option value="all">All Instructors</option>
            {instructors.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name}
              </option>
            ))}
          </Select>

          <Select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            aria-label="Filter by vehicle"
          >
            <option value="all">All Vehicles</option>
            {vehicles.map((veh) => (
              <option key={veh.id} value={veh.id}>
                {veh.registrationNumber}
              </option>
            ))}
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as ScheduledLessonStatus | 'all'
              )
            }
            aria-label="Filter by lesson status"
          >
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </CardContent>
      </Card>

      {/* Daily or Weekly View */}
      {viewMode === 'daily' ? (
        filteredLessons.length === 0 ? (
          <EmptyState
            title="No lessons scheduled for this day"
            description={`No lessons found on ${selectedDate} matching your filters.`}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setRescheduleTarget(null)
                  setDialogOpen(true)
                }}
              >
                <Plus className="size-4" />
                Schedule Lesson
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredLessons.map((lesson) => {
              const badge = STATUS_BADGE_MAP[lesson.status]
              return (
                <Card key={lesson.id} className={`py-4 ${badge.borderClass}`}>
                  <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="gap-1 font-mono">
                          <Clock className="size-3" />
                          {formatTimeRange(
                            lesson.startTime,
                            lesson.durationMinutes
                          )}{' '}
                          ({lesson.durationMinutes}m)
                        </Badge>
                        <span className="font-semibold">
                          {lesson.learnerName}
                        </span>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                        <Badge variant="secondary" className="capitalize">
                          {lesson.lessonType}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Instructor: <strong>{lesson.instructorName}</strong> ·
                        Vehicle:{' '}
                        <span className="font-mono">
                          {lesson.vehicleRegistration}
                        </span>{' '}
                        · {lesson.courseName}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="size-3.5" />
                        {lesson.pickupLocation}
                      </p>
                    </div>

                    {lesson.status !== 'cancelled' &&
                      lesson.status !== 'completed' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button size="sm" variant="ghost" asChild>
                            <Link
                              to={`/office/payments?enrollmentId=${encodeURIComponent(
                                enrollments.find(
                                  (e) => e.learnerId === lesson.learnerId
                                )?.id ?? ''
                              )}`}
                            >
                              <CreditCard className="size-3.5" />
                              Payment
                            </Link>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setHandoffEnrollment(null)
                              setRescheduleTarget(lesson)
                              setDialogOpen(true)
                            }}
                          >
                            Reschedule
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={() =>
                              updateStatus.mutate({
                                lessonId: lesson.id,
                                status: 'cancelled',
                              })
                            }
                          >
                            <XCircle className="size-3.5" />
                            Cancel
                          </Button>
                        </div>
                      )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-7">
          {weekDates.map((dateStr, idx) => {
            const dayLessons = filteredLessons.filter((l) => l.date === dateStr)
            return (
              <Card key={dateStr} className="py-3">
                <CardHeader className="px-3 pb-2">
                  <CardTitle className="text-xs font-semibold">
                    {DAY_NAMES[idx]}
                  </CardTitle>
                  <CardDescription className="text-[11px]">
                    {dateStr}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 px-3">
                  {dayLessons.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-muted-foreground">
                      No lessons
                    </p>
                  ) : (
                    dayLessons.map((lesson) => {
                      const badge = STATUS_BADGE_MAP[lesson.status]
                      return (
                        <div
                          key={lesson.id}
                          className="space-y-1 rounded-md border bg-muted/30 p-2 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-semibold">
                              {lesson.startTime}
                            </span>
                            <Badge
                              variant={badge.variant}
                              className="px-1.5 py-0 text-[10px]"
                            >
                              {badge.label}
                            </Badge>
                          </div>
                          <p className="truncate font-medium">
                            {lesson.learnerName}
                          </p>
                          <p className="truncate text-muted-foreground">
                            {lesson.instructorName}
                          </p>
                          <p className="truncate font-mono text-muted-foreground">
                            {lesson.vehicleRegistration}
                          </p>
                        </div>
                      )
                    })
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <LessonFormDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        rescheduleLesson={rescheduleTarget}
        defaultEnrollment={handoffEnrollment}
        defaultDate={selectedDate}
      />
    </div>
  )
}


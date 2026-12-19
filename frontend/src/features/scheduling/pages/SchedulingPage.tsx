import { useMemo, useState } from 'react'
import { Calendar, CalendarDays, Clock, MapPin, Plus, XCircle } from 'lucide-react'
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
import { LessonFormDialog } from '../components/LessonFormDialog'
import {
  useInstructors,
  useScheduledLessons,
  useUpdateLessonStatus,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import type { ScheduledLesson, ScheduledLessonStatus } from '../types'
import { formatTimeRange } from '../utils/conflictDetection'

const DEFAULT_DATE = '2026-12-19'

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
  { label: string; variant: 'default' | 'warning' | 'success' | 'destructive' }
> = {
  scheduled: { label: 'Scheduled', variant: 'default' },
  in_progress: { label: 'In Progress', variant: 'warning' },
  completed: { label: 'Completed', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'destructive' },
}

export function SchedulingPage() {
  const { data: lessons, isLoading, isError, refetch } = useScheduledLessons()
  const { data: instructors = [] } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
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
                <Card key={lesson.id} className="py-4">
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
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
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
        onOpenChange={setDialogOpen}
        rescheduleLesson={rescheduleTarget}
        defaultDate={selectedDate}
      />
    </div>
  )
}


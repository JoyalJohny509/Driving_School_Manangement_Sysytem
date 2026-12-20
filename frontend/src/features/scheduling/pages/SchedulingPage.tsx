import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  User,
  XCircle,
} from 'lucide-react'
import type { TimeOfDayPreset } from '@/components/three/BookingStage3D'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import type { Enrollment } from '@/features/office/enrollmentTypes'
import { useEnrollments } from '@/features/office/hooks/useOfficeQueries'
import { LessonFormDialog } from '../components/LessonFormDialog'
import {
  ScheduleCalendarGrid,
  type EmptySlotSelection,
} from '../components/ScheduleCalendarGrid'
import {
  useInstructors,
  useScheduledLessons,
  useUpdateLessonStatus,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import type { ScheduledLesson } from '../types'
import { formatTimeRange } from '../utils/conflictDetection'

const BookingStage3D = lazy(
  () => import('@/components/three/BookingStage3D')
)

function getTodayIst(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  )
}

function getNowMinutesIst(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return h * 60 + m
}

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
  dt.setUTCDate(dt.getUTCDate() + delta)
  return dt.toISOString().slice(0, 10)
}

function getWeekDates(anchorDate: string): string[] {
  const [y, m, d] = anchorDate.split('-').map(Number)
  const base = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
  const day = base.getUTCDay()
  const mondayOffset = day === 0 ? -6 : 1 - day
  const monday = addDays(anchorDate, mondayOffset)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

function formatDateHeading(viewMode: 'daily' | 'weekly', selectedDate: string, weekDates: string[]): string {
  if (viewMode === 'daily') {
    const [y, m, d] = selectedDate.split('-').map(Number)
    const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt)
  }
  const [sy, sm, sd] = weekDates[0].split('-').map(Number)
  const [ey, em, ed] = weekDates[6].split('-').map(Number)
  const sDt = new Date(Date.UTC(sy, sm - 1, sd))
  const eDt = new Date(Date.UTC(ey, em - 1, ed))
  const sLabel = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: sm === em ? undefined : 'short',
    timeZone: 'UTC',
  }).format(sDt)
  const eLabel = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(eDt)
  return `${sLabel} – ${eLabel}`
}

function getTimeOfDayFromIstTime(startTime: string): TimeOfDayPreset {
  const hour = Number(startTime.split(':')[0] ?? 12)
  if (hour >= 6 && hour < 9) return 'morning'
  if (hour >= 18) return 'evening'
  return 'midday'
}

function getDisplayStatus(lesson: ScheduledLesson): {
  label: string
  variant: 'default' | 'warning' | 'success' | 'destructive' | 'secondary'
} {
  if (lesson.rawStatus === 'late_cancelled') {
    return { label: 'Late Cancel', variant: 'destructive' }
  }
  if (lesson.rawStatus === 'cancelled' || lesson.status === 'cancelled') {
    return { label: 'Cancelled', variant: 'destructive' }
  }
  if (lesson.rawStatus === 'completed' || lesson.status === 'completed') {
    return { label: 'Completed', variant: 'success' }
  }
  if (lesson.rawStatus === 'reassigned') {
    return { label: 'Reassigned', variant: 'warning' }
  }
  if (lesson.status === 'in_progress') {
    return { label: 'In Progress', variant: 'warning' }
  }
  return { label: 'Scheduled', variant: 'default' }
}

export function SchedulingPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const todayIst = useMemo(() => getTodayIst(), [])
  const [nowMinutesIst, setNowMinutesIst] = useState<number>(getNowMinutesIst)

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMinutesIst(getNowMinutesIst())
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily')
  const [groupBy, setGroupBy] = useState<'instructors' | 'vehicles'>('instructors')
  const [selectedDate, setSelectedDate] = useState(todayIst)
  const [instructorFilter, setInstructorFilter] = useState('all')
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<'all' | 'car' | 'scooter'>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null)
  const [conflictBanner, setConflictBanner] = useState<string | null>(null)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [rescheduleTarget, setRescheduleTarget] = useState<ScheduledLesson | null>(null)
  const [handoffEnrollment, setHandoffEnrollment] = useState<Enrollment | null>(null)
  const [slotPrefill, setSlotPrefill] = useState<EmptySlotSelection | null>(null)

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate])
  const queryParams = useMemo(
    () =>
      viewMode === 'daily'
        ? {
            startDate: selectedDate,
            endDate: selectedDate,
            instructorId: instructorFilter !== 'all' ? instructorFilter : undefined,
            status: statusFilter !== 'all' ? statusFilter : undefined,
          }
        : {
            startDate: weekDates[0],
            endDate: weekDates[6],
            instructorId: instructorFilter !== 'all' ? instructorFilter : undefined,
            status: statusFilter !== 'all' ? statusFilter : undefined,
          },
    [viewMode, selectedDate, weekDates, instructorFilter, statusFilter]
  )

  const {
    data: lessons,
    isLoading,
    isError,
    error,
    refetch,
  } = useScheduledLessons(queryParams)
  const { data: instructors = [] } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
  const { data: enrollments = [] } = useEnrollments()
  const updateStatus = useUpdateLessonStatus()

  const enrollmentIdParam = searchParams.get('enrollmentId')

  useEffect(() => {
    if (!enrollmentIdParam || enrollments.length === 0) return
    const matched = enrollments.find((e) => e.id === enrollmentIdParam)
    if (matched) {
      setRescheduleTarget(null)
      setSlotPrefill(null)
      setHandoffEnrollment(matched)
      setDialogOpen(true)
    }
  }, [enrollmentIdParam, enrollments])

  useEffect(() => {
    if (!conflictBanner) return
    const timer = window.setTimeout(() => setConflictBanner(null), 6000)
    return () => window.clearTimeout(timer)
  }, [conflictBanner])

  const filteredLessons = useMemo(() => {
    if (!lessons) return []
    return lessons
      .filter((l) => {
        if (vehicleTypeFilter !== 'all') {
          const isScooter = l.lessonType === 'scooter'
          if (vehicleTypeFilter === 'scooter' && !isScooter) return false
          if (vehicleTypeFilter === 'car' && isScooter) return false
        }
        return true
      })
      .sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
      )
  }, [lessons, vehicleTypeFilter])

  // Auto-select next upcoming active lesson (or first lesson in view)
  const selectedLesson = useMemo(() => {
    if (filteredLessons.length === 0) return null
    const explicit = selectedLessonId
      ? filteredLessons.find((l) => l.id === selectedLessonId)
      : null
    if (explicit) return explicit
    const upcomingActive = filteredLessons.find(
      (l) =>
        l.status !== 'cancelled' &&
        l.status !== 'completed' &&
        (l.date > todayIst ||
          (l.date === todayIst &&
            Number(l.startTime.split(':')[0] ?? 0) * 60 +
              Number(l.startTime.split(':')[1] ?? 0) +
              l.durationMinutes >=
              nowMinutesIst))
    )
    return upcomingActive ?? filteredLessons[0]
  }, [filteredLessons, selectedLessonId, todayIst, nowMinutesIst])

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open)
    if (!open) {
      setHandoffEnrollment(null)
      setSlotPrefill(null)
      if (enrollmentIdParam) {
        const next = new URLSearchParams(searchParams)
        next.delete('enrollmentId')
        setSearchParams(next, { replace: true })
      }
    }
  }

  const handleNavigate = (dir: -1 | 0 | 1) => {
    setSelectedLessonId(null)
    if (dir === 0) {
      setSelectedDate(todayIst)
      return
    }
    const step = viewMode === 'weekly' ? 7 * dir : dir
    setSelectedDate((prev) => addDays(prev, step))
  }

  const handleSelectEmptySlot = (slot: EmptySlotSelection) => {
    setConflictBanner(null)
    setRescheduleTarget(null)
    setHandoffEnrollment(null)
    setSlotPrefill(slot)
    setDialogOpen(true)
  }

  const selectedVehicleType: 'car' | 'scooter' =
    selectedLesson?.lessonType === 'scooter' ? 'scooter' : 'car'
  const selectedStageTime: TimeOfDayPreset = selectedLesson
    ? getTimeOfDayFromIstTime(selectedLesson.startTime)
    : 'midday'
  const selectedVehicleLabel = selectedLesson
    ? `${selectedLesson.vehicleModel ? `${selectedLesson.vehicleModel} · ` : ''}${selectedLesson.vehicleRegistration}`
    : undefined

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Lesson Scheduling &amp; Calendar
          </h2>
          <p className="text-sm text-muted-foreground">
            IST operating hours (06:00–20:00) · Car 45m/60m · Scooter 30m
          </p>
        </div>

        <Button
          onClick={() => {
            setRescheduleTarget(null)
            setHandoffEnrollment(null)
            setSlotPrefill(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="size-4" />
          Schedule Lesson
        </Button>
      </div>

      {/* Real 409 SLOT_TAKEN Conflict Banner */}
      {conflictBanner && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-status-conflict-border bg-status-conflict-muted px-3.5 py-2.5 text-xs font-medium text-status-conflict-foreground">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>409 SLOT_TAKEN: {conflictBanner}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => setConflictBanner(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* Live Dispatch Stage — Strictly Bound to Selected DB Lesson */}
      <Card className="overflow-hidden py-0">
        <div className="grid gap-0 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-4 p-4 lg:col-span-5">
            {!selectedLesson ? (
              <div className="flex h-full flex-col justify-center space-y-2 py-4">
                <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Selected Lesson
                </p>
                <p className="text-sm font-medium text-foreground">
                  No lesson selected
                </p>
                <p className="text-xs text-muted-foreground">
                  Pick a lesson block or click an open slot on the calendar to
                  schedule.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Selected Lesson
                    </span>
                    <Badge variant={getDisplayStatus(selectedLesson).variant}>
                      {getDisplayStatus(selectedLesson).label}
                    </Badge>
                    {selectedLesson.homePickup && (
                      <Badge className="bg-accent-blue text-white">
                        Home Pick-up
                      </Badge>
                    )}
                  </div>
                  <h3 className="text-lg font-bold leading-tight">
                    {selectedLesson.learnerName}
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <p className="text-[11px] text-muted-foreground">
                      Date &amp; Time (IST)
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-medium tabular-nums">
                      <Clock className="size-3 text-muted-foreground" />
                      {selectedLesson.date.slice(5)} ·{' '}
                      {formatTimeRange(
                        selectedLesson.startTime,
                        selectedLesson.durationMinutes
                      )}{' '}
                      ({selectedLesson.durationMinutes}m)
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">
                      Instructor
                    </p>
                    <p className="mt-0.5 truncate font-medium">
                      {selectedLesson.instructorName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Vehicle</p>
                    <p className="mt-0.5 truncate font-medium">
                      {selectedLesson.vehicleModel
                        ? `${selectedLesson.vehicleModel} · `
                        : ''}
                      <span className="font-mono">
                        {selectedLesson.vehicleRegistration}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Pick-up</p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-medium">
                      <MapPin className="size-3 text-muted-foreground" />
                      {selectedLesson.homePickup ? 'Home Pick-up' : 'At School'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/office/learners/${selectedLesson.learnerId}`}>
                      <User className="size-3.5" />
                      View Learner
                    </Link>
                  </Button>
                  {selectedLesson.status !== 'completed' &&
                    selectedLesson.status !== 'cancelled' && (
                      <>
                        <Button
                          size="sm"
                          disabled={updateStatus.isPending}
                          onClick={() =>
                            updateStatus.mutate({
                              lessonId: selectedLesson.id,
                              status: 'completed',
                            })
                          }
                        >
                          <CheckCircle2 className="size-3.5" />
                          Complete
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setHandoffEnrollment(null)
                            setSlotPrefill(null)
                            setRescheduleTarget(selectedLesson)
                            setDialogOpen(true)
                          }}
                        >
                          Reschedule
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          disabled={updateStatus.isPending}
                          onClick={() =>
                            updateStatus.mutate({
                              lessonId: selectedLesson.id,
                              status: 'cancelled',
                            })
                          }
                        >
                          <XCircle className="size-3.5" />
                          Cancel
                        </Button>
                      </>
                    )}
                </div>
              </>
            )}
          </div>

          <div className="h-56 border-t bg-muted/20 p-2 lg:col-span-7 lg:border-t-0 lg:border-l">
            {selectedLesson ? (
              <Suspense
                fallback={<Skeleton className="h-full w-full rounded-xl" />}
              >
                <BookingStage3D
                  compact
                  className="h-full w-full"
                  vehicleType={selectedVehicleType}
                  timeOfDay={selectedStageTime}
                  homePickup={Boolean(selectedLesson.homePickup)}
                  conflict={Boolean(conflictBanner)}
                  label={selectedVehicleLabel}
                />
              </Suspense>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border text-center text-xs text-muted-foreground">
                <Calendar className="size-6 opacity-50" />
                <span>Select any lesson on the calendar to inspect its vehicle &amp; slot</span>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Calendar Navigation & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-border">
            <Button
              size="icon"
              variant="ghost"
              className="size-8 rounded-r-none"
              onClick={() => handleNavigate(-1)}
              aria-label="Previous period"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 rounded-none border-x border-border px-2.5 text-xs"
              onClick={() => handleNavigate(0)}
            >
              Today
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8 rounded-l-none"
              onClick={() => handleNavigate(1)}
              aria-label="Next period"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <span className="text-sm font-semibold tabular-nums">
            {formatDateHeading(viewMode, selectedDate, weekDates)}
          </span>
          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'daily'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Calendar className="size-3" />
              Daily
            </button>
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'weekly'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <CalendarDays className="size-3" />
              Weekly
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'daily' && (
            <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-xs">
              {(['instructors', 'vehicles'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupBy(g)}
                  className={`rounded px-2 py-1 font-medium capitalize transition-colors ${
                    groupBy === g
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}

          <Select
            value={instructorFilter}
            onChange={(e) => setInstructorFilter(e.target.value)}
            className="h-8 w-36 text-xs"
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
            value={vehicleTypeFilter}
            onChange={(e) =>
              setVehicleTypeFilter(e.target.value as 'all' | 'car' | 'scooter')
            }
            className="h-8 w-28 text-xs"
            aria-label="Filter by vehicle type"
          >
            <option value="all">All Types</option>
            <option value="car">Car</option>
            <option value="scooter">Scooter</option>
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 w-32 text-xs"
            aria-label="Filter by lesson status"
          >
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="reassigned">Reassigned</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </div>
      </div>

      {/* Calendar Grid */}
      {isLoading ? (
        <LoadingState rows={6} />
      ) : isError || !lessons ? (
        <ErrorState
          title="Unable to load schedule"
          message="Could not fetch lesson schedule from the server."
          error={error}
          onRetry={() => void refetch()}
        />
      ) : (
        <ScheduleCalendarGrid
          viewMode={viewMode}
          groupBy={groupBy}
          selectedDate={selectedDate}
          weekDates={weekDates}
          todayIst={todayIst}
          nowMinutesIst={nowMinutesIst}
          lessons={filteredLessons}
          instructors={instructors}
          vehicles={vehicles}
          selectedLessonId={selectedLesson?.id ?? null}
          onSelectLesson={(lesson) => {
            setConflictBanner(null)
            setSelectedLessonId(lesson.id)
          }}
          onSelectEmptySlot={handleSelectEmptySlot}
          onJumpToDay={(dateStr) => {
            setSelectedDate(dateStr)
            setViewMode('daily')
            setSelectedLessonId(null)
          }}
        />
      )}

      <LessonFormDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        rescheduleLesson={rescheduleTarget}
        defaultEnrollment={handoffEnrollment}
        defaultDate={slotPrefill?.date ?? selectedDate}
        defaultStartTime={slotPrefill?.startTime}
        defaultInstructorId={slotPrefill?.instructorId}
        defaultVehicleId={slotPrefill?.vehicleId}
        onConflictError={(msg) => setConflictBanner(msg)}
      />
    </div>
  )
}

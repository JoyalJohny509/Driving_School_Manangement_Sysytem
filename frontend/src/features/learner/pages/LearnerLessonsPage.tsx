import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  RefreshCw,
  XCircle,
} from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { useRole } from '@/context/RoleContext'
import {
  formatTimeRange,
  isLateCancellation,
} from '@/features/scheduling/utils/conflictDetection'
import { ApiError, apiRequest } from '@/lib/api/client'
import { learnerKeys, useLearnerDashboard } from '../hooks/useLearnerQueries'

interface SlotInstructor {
  id: string
  full_name: string
}

interface SlotVehicle {
  id: string
  reg_number: string
  model: string
}

interface AvailableSlot {
  start_time: string
  end_time: string
  available_instructors: SlotInstructor[]
  available_vehicles: SlotVehicle[]
}

interface LearnerEnrollmentRow {
  id: string
  learner_id: string
  course_id: string
  course_name: string
  vehicle_kind: 'car' | 'scooter' | string
  total_lessons: number
  lessons_remaining: number
  status: string
  enrolled_at: string
}

interface EnrollmentsListResponse {
  items: LearnerEnrollmentRow[]
  count: number
}

interface SlotsResponse {
  date: string
  vehicle_kind: 'car' | 'scooter'
  duration_minutes: number
  total_open_slots: number
  slots: AvailableSlot[]
}

function todayIst(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  )
}

function formatIstTime(iso: string): string {
  const d = new Date(iso)
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
}

export function LearnerLessonsPage() {
  const { user } = useRole()
  const queryClient = useQueryClient()
  const {
    data: dashboard,
    isLoading,
    isError,
    error,
    refetch,
  } = useLearnerDashboard()

  const [selectedDate, setSelectedDate] = useState(todayIst)
  const [womanOnly, setWomanOnly] = useState(false)
  const [homePickup, setHomePickup] = useState(false)
  const [selectedSlotStart, setSelectedSlotStart] = useState<string>('')
  const [selectedInstructorId, setSelectedInstructorId] = useState<string>('')
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('')
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string>('')

  const enrollmentsQuery = useQuery({
    queryKey: ['learner-portal', 'enrollments', user.id],
    queryFn: () =>
      apiRequest<EnrollmentsListResponse>(
        `/enrollments?learner_id=${encodeURIComponent(user.id)}`
      ),
    enabled: Boolean(user.id),
  })

  const activeEnrollments = useMemo(() => {
    const fromApi = (enrollmentsQuery.data?.items ?? []).filter(
      (e) => e.status === 'active'
    )
    if (fromApi.length > 0) return fromApi
    const dash = dashboard?.enrollment
    if (dash && dash.status === 'active') {
      return [
        {
          id: dash.id,
          learner_id: user.id,
          course_id: dash.courseId,
          course_name: dash.courseName,
          vehicle_kind: dash.vehicleType === 'two-wheeler' ? 'scooter' : 'car',
          total_lessons: dashboard?.learner?.totalLessons ?? dash.includedLessons,
          lessons_remaining: Math.max(
            0,
            (dashboard?.learner?.totalLessons ?? dash.includedLessons) -
              (dashboard?.learner?.completedLessons ?? 0)
          ),
          status: dash.status,
          enrolled_at: '',
        },
      ]
    }
    return []
  }, [enrollmentsQuery.data, dashboard?.enrollment, dashboard?.learner, user.id])

  const activeEnrollment = useMemo(() => {
    if (selectedEnrollmentId) {
      const match = activeEnrollments.find((e) => e.id === selectedEnrollmentId)
      if (match) return match
    }
    return activeEnrollments[0] ?? null
  }, [activeEnrollments, selectedEnrollmentId])

  const totalLessons = activeEnrollment?.total_lessons ?? 0
  const remainingLessons = activeEnrollment?.lessons_remaining ?? 0
  const vehicleKind: 'car' | 'scooter' =
    activeEnrollment?.vehicle_kind === 'scooter' ? 'scooter' : 'car'
  const durationMinutes = vehicleKind === 'scooter' ? 30 : 45

  const slotsQuery = useQuery({
    queryKey: [
      'learner-portal',
      'slots',
      user.id,
      selectedDate,
      vehicleKind,
      womanOnly,
      homePickup,
    ],
    queryFn: () =>
      apiRequest<SlotsResponse>(
        `/slots?date=${encodeURIComponent(selectedDate)}&vehicle_kind=${vehicleKind}&woman_instructor=${womanOnly}&home_pickup=${homePickup}`
      ),
    enabled: Boolean(user.id && activeEnrollment),
  })

  const slots = useMemo(() => slotsQuery.data?.slots ?? [], [slotsQuery.data])
  const selectedSlot = useMemo(
    () => slots.find((s) => s.start_time === selectedSlotStart) ?? null,
    [slots, selectedSlotStart]
  )

  const effectiveInstructorId =
    selectedInstructorId &&
    selectedSlot?.available_instructors.some((i) => i.id === selectedInstructorId)
      ? selectedInstructorId
      : (selectedSlot?.available_instructors[0]?.id ?? '')

  const effectiveVehicleId =
    selectedVehicleId &&
    selectedSlot?.available_vehicles.some((v) => v.id === selectedVehicleId)
      ? selectedVehicleId
      : (selectedSlot?.available_vehicles[0]?.id ?? '')

  const bookMutation = useMutation({
    mutationFn: () =>
      apiRequest('/lessons', {
        method: 'POST',
        body: {
          enrollment_id: activeEnrollment?.id,
          learner_id: user.id,
          instructor_id: effectiveInstructorId,
          vehicle_id: effectiveVehicleId,
          vehicle_kind: vehicleKind,
          start_time: selectedSlotStart,
          duration_minutes: durationMinutes,
          home_pickup: homePickup,
          is_extra_lesson: remainingLessons <= 0,
        },
      }),
    onSuccess: async () => {
      setBookingError(null)
      setBookingSuccess('Class booked successfully.')
      setSelectedSlotStart('')
      setSelectedInstructorId('')
      setSelectedVehicleId('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: learnerKeys.dashboard(user.id) }),
        queryClient.invalidateQueries({ queryKey: ['learner-portal', 'enrollments', user.id] }),
        slotsQuery.refetch(),
      ])
    },
    onError: (err) => {
      setBookingSuccess(null)
      const msg =
        err instanceof ApiError
          ? `HTTP ${err.status} (${err.code}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Unable to book this slot.'
      setBookingError(msg)
      if (err instanceof ApiError && err.status === 409) {
        void slotsQuery.refetch()
      }
    },
  })

  const cancelMutation = useMutation({
    mutationFn: (lessonId: string) =>
      apiRequest(`/lessons/${encodeURIComponent(lessonId)}/status`, {
        method: 'PATCH',
        body: { status: 'cancelled' },
      }),
    onSuccess: async () => {
      setCancelError(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: learnerKeys.dashboard(user.id) }),
        queryClient.invalidateQueries({ queryKey: ['learner-portal', 'enrollments', user.id] }),
        slotsQuery.refetch(),
      ])
    },
    onError: (err) => {
      setCancelError(
        err instanceof ApiError
          ? `HTTP ${err.status} (${err.code}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Failed to cancel lesson.'
      )
    },
  })

  if (isLoading) return <LoadingState rows={4} />
  if (isError || !dashboard) {
    return (
      <ErrorState
        title="Unable to load Lesson Booking"
        message="Could not fetch your lessons and available slots."
        error={error}
        onRetry={() => void refetch()}
      />
    )
  }

  const { upcomingLessons } = dashboard

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Schedule a Class
          </h2>
          <p className="text-sm text-muted-foreground">
            Book open IST slots directly for your account (06:00–20:00 IST).
          </p>
        </div>
        {activeEnrollment && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={remainingLessons > 0 ? 'success' : 'warning'}
              className="tabular-nums"
            >
              {remainingLessons} / {totalLessons} credits left
            </Badge>
            <Badge variant="outline" className="capitalize">
              {vehicleKind} · {durationMinutes}m
            </Badge>
          </div>
        )}
      </div>

      {!activeEnrollment ? (
        <EmptyState
          title="No active course enrollment yet"
          description="No active course enrollment yet — contact the office to enroll."
        />
      ) : (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  Pick an Available Slot
                </CardTitle>
                <CardDescription>
                  Course: {activeEnrollment.course_name} · {durationMinutes} min per session
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void slotsQuery.refetch()}
                disabled={slotsQuery.isFetching}
              >
                <RefreshCw
                  className={`size-3.5 ${slotsQuery.isFetching ? 'animate-spin' : ''}`}
                />
                Refresh Slots
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeEnrollments.length > 1 && (
              <div className="space-y-1.5">
                <Label>Select Enrolled Course</Label>
                <div className="flex flex-wrap gap-2">
                  {activeEnrollments.map((enr) => {
                    const isSelected = enr.id === activeEnrollment.id
                    const kindLabel = enr.vehicle_kind === 'scooter' ? 'Scooter' : 'Car'
                    return (
                      <Button
                        key={enr.id}
                        type="button"
                        size="sm"
                        variant={isSelected ? 'default' : 'outline'}
                        onClick={() => {
                          setSelectedEnrollmentId(enr.id)
                          setSelectedSlotStart('')
                          setSelectedInstructorId('')
                          setSelectedVehicleId('')
                          setBookingError(null)
                          setBookingSuccess(null)
                        }}
                      >
                        {enr.course_name} ({kindLabel} {'\u00b7'} {enr.lessons_remaining}/{enr.total_lessons} left)
                      </Button>
                    )
                  })}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="lb-date">Date (IST)</Label>
                <Input
                  id="lb-date"
                  type="date"
                  min={todayIst()}
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value)
                    setSelectedSlotStart('')
                    setBookingError(null)
                    setBookingSuccess(null)
                  }}
                  className="w-44"
                />
              </div>

              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-xs font-medium">
                <input
                  type="checkbox"
                  className="size-4 rounded border"
                  checked={womanOnly}
                  onChange={(e) => {
                    setWomanOnly(e.target.checked)
                    setSelectedSlotStart('')
                  }}
                />
                Woman Instructor
              </label>

              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-xs font-medium">
                <input
                  type="checkbox"
                  className="size-4 rounded border"
                  checked={homePickup}
                  onChange={(e) => setHomePickup(e.target.checked)}
                />
                Home Pick-up
              </label>
            </div>

            {slotsQuery.isLoading ? (
              <LoadingState rows={2} />
            ) : slotsQuery.isError ? (
              <ErrorState
                title="Could not load open slots"
                message="Unable to fetch available slots from the server."
                error={slotsQuery.error}
                onRetry={() => void slotsQuery.refetch()}
              />
            ) : slots.length === 0 ? (
              <EmptyState
                title="No open slots for this date"
                description="Try another date or toggle off the Woman Instructor filter."
              />
            ) : (
              <div className="grid gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {slots.map((slot) => {
                  const isActive = slot.start_time === selectedSlotStart
                  return (
                    <button
                      key={slot.start_time}
                      type="button"
                      onClick={() => {
                        setSelectedSlotStart(slot.start_time)
                        setSelectedInstructorId(slot.available_instructors[0]?.id ?? '')
                        setSelectedVehicleId(slot.available_vehicles[0]?.id ?? '')
                        setBookingError(null)
                        setBookingSuccess(null)
                      }}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card hover:bg-muted/60'
                      }`}
                    >
                      <p className="font-semibold tabular-nums">
                        {formatIstTime(slot.start_time)} – {formatIstTime(slot.end_time)}
                      </p>
                      <p
                        className={`mt-0.5 text-[11px] tabular-nums ${
                          isActive ? 'text-primary-foreground/80' : 'text-muted-foreground'
                        }`}
                      >
                        {slot.available_instructors.length} inst · {slot.available_vehicles.length} veh
                      </p>
                    </button>
                  )
                })}
              </div>
            )}

            {selectedSlot && (
              <div className="space-y-3 rounded-lg border bg-muted/30 p-3.5 text-xs">
                <p className="font-semibold">
                  Selected: {selectedDate} · {formatIstTime(selectedSlot.start_time)}–
                  {formatIstTime(selectedSlot.end_time)} IST
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Instructor</Label>
                    <select
                      className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                      value={effectiveInstructorId}
                      onChange={(e) => setSelectedInstructorId(e.target.value)}
                    >
                      {selectedSlot.available_instructors.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Vehicle</Label>
                    <select
                      className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                      value={effectiveVehicleId}
                      onChange={(e) => setSelectedVehicleId(e.target.value)}
                    >
                      {selectedSlot.available_vehicles.map((veh) => (
                        <option key={veh.id} value={veh.id}>
                          {veh.reg_number} ({veh.model})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <Button
                  disabled={
                    bookMutation.isPending ||
                    !effectiveInstructorId ||
                    !effectiveVehicleId
                  }
                  onClick={() => bookMutation.mutate()}
                >
                  <Plus className="size-4" />
                  {bookMutation.isPending
                    ? 'Booking...'
                    : remainingLessons <= 0
                      ? 'Book Extra Lesson'
                      : 'Confirm Booking'}
                </Button>
              </div>
            )}

            {bookingError && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{bookingError}</span>
              </div>
            )}

            {bookingSuccess && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>{bookingSuccess}</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Upcoming Lessons */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Your Scheduled Lessons</CardTitle>
          <CardDescription>
            Policy: Cancelling less than 3 hours before start time still counts
            against your course lessons.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {cancelError && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {cancelError}
            </div>
          )}
          {upcomingLessons.length === 0 ? (
            <EmptyState
              title="No upcoming lessons"
              description="Book a lesson slot above to get started."
            />
          ) : (
            upcomingLessons.map((lesson) => {
              const late = isLateCancellation(lesson.date, lesson.startTime)
              return (
                <div
                  key={lesson.id}
                  className="flex flex-col gap-3 rounded-lg border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="gap-1 tabular-nums">
                        <Calendar className="size-3" />
                        {lesson.date}
                      </Badge>
                      <Badge variant="secondary" className="gap-1 font-mono tabular-nums">
                        <Clock className="size-3" />
                        {formatTimeRange(
                          lesson.startTime,
                          lesson.durationMinutes
                        )}
                      </Badge>
                      {late && (
                        <Badge variant="warning">
                          &lt;3h Window (Late Cancel Counts)
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground">
                      Instructor: {lesson.instructorName} · Vehicle:{' '}
                      <span className="font-mono">{lesson.vehicleRegistration}</span>
                    </p>
                    <p className="flex items-center gap-1 text-muted-foreground">
                      <MapPin className="size-3.5" />
                      {lesson.pickupLocation}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate(lesson.id)}
                  >
                    <XCircle className="size-3.5" />
                    Cancel
                  </Button>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}

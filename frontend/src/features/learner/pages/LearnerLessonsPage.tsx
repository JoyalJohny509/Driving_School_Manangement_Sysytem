import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  Calendar,
  Clock,
  MapPin,
  Plus,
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
import { Select } from '@/components/ui/select'
import {
  useInstructors,
  useSaveLesson,
  useScheduledLessons,
  useScheduleNotifications,
  useUpdateLessonStatus,
  useVehicles,
} from '@/features/scheduling/hooks/useSchedulingQueries'
import type { LessonType, ScheduledLesson } from '@/features/scheduling/types'
import {
  detectSchedulingConflicts,
  EXTRA_LESSON_DEFAULT_PRICE,
  formatTimeRange,
  isLateCancellation,
} from '@/features/scheduling/utils/conflictDetection'
import { useRole } from '@/context/RoleContext'
import { useLearnerDashboard } from '../hooks/useLearnerQueries'

function todayIsoDate(): string {
  return new Date().toISOString().split('T')[0]
}

export function LearnerLessonsPage() {
  const { user } = useRole()
  const { data: dashboard, isLoading, isError, error, refetch } = useLearnerDashboard()
  const { data: allLessons = [] } = useScheduledLessons()
  const { data: instructors = [] } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
  const { data: notifications = [] } = useScheduleNotifications(user.id)
  const saveLesson = useSaveLesson()
  const updateStatus = useUpdateLessonStatus()

  const [womanOnly, setWomanOnly] = useState(false)
  const [date, setDate] = useState(todayIsoDate)
  const [startTime, setStartTime] = useState('09:30')
  const [instructorId, setInstructorId] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [lessonType, setLessonType] = useState<LessonType>('car')
  const [rescheduleTarget, setRescheduleTarget] =
    useState<ScheduledLesson | null>(null)

  const filteredInstructors = useMemo(
    () =>
      instructors.filter(
        (i) =>
          i.status === 'active' &&
          !i.isAbsent &&
          (!womanOnly || i.gender === 'female')
      ),
    [instructors, womanOnly]
  )

  const activeInstructorId = instructorId || filteredInstructors[0]?.id || ''
  const activeVehicleId =
    vehicleId || vehicles.find((v) => v.status !== 'under_maintenance')?.id || ''

  const durationMinutes =
    lessonType === 'scooter' ? 30 : lessonType === 'refresher' ? 60 : 45

  const conflicts = useMemo(
    () =>
      detectSchedulingConflicts(
        {
          date,
          startTime,
          durationMinutes,
          instructorId: activeInstructorId,
          vehicleId: activeVehicleId,
          ignoreLessonId: rescheduleTarget?.id,
        },
        allLessons,
        instructors,
        vehicles
      ),
    [
      date,
      startTime,
      durationMinutes,
      activeInstructorId,
      activeVehicleId,
      rescheduleTarget?.id,
      allLessons,
      instructors,
      vehicles,
    ]
  )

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

  const { learner, upcomingLessons, enrollment } = dashboard
  const remaining = Math.max(0, learner.totalLessons - learner.completedLessons)
  const isExtra = remaining === 0 || lessonType === 'extra'

  const handleBookOrReschedule = async () => {
    if (conflicts.hasConflict || !activeInstructorId || !activeVehicleId) return
    await saveLesson.mutateAsync({
      values: {
        learnerId: learner.id,
        instructorId: activeInstructorId,
        vehicleId: activeVehicleId,
        courseId: enrollment?.courseId ?? '',
        lessonType: remaining === 0 ? 'extra' : lessonType,
        date,
        startTime,
        durationMinutes,
        pickupLocation: learner.address,
        notes: isExtra
          ? `Extra lesson (₹${EXTRA_LESSON_DEFAULT_PRICE})`
          : undefined,
      },
      rescheduleId: rescheduleTarget?.id,
    })
    setRescheduleTarget(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Self-Service Lesson Booking
          </h2>
          <p className="text-sm text-muted-foreground">
            Book, reschedule, or cancel lessons between 06:00 AM and 08:00 PM.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={remaining > 0 ? 'success' : 'warning'}>
            {remaining} Lessons Remaining
          </Badge>
          {remaining === 0 && (
            <Badge variant="outline">
              Extra Lesson: ₹{EXTRA_LESSON_DEFAULT_PRICE}/lesson
            </Badge>
          )}
        </div>
      </div>

      {/* Schedule Change Notifications */}
      {notifications.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/40 py-3 dark:border-amber-900 dark:bg-amber-950/20">
          <CardContent className="space-y-1.5 text-xs">
            <p className="flex items-center gap-1.5 font-semibold">
              <Bell className="size-3.5 text-amber-600" />
              Schedule Updates
            </p>
            {notifications.slice(0, 3).map((n) => (
              <p key={n.id} className="text-muted-foreground">
                • {n.message}
              </p>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Booking Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {rescheduleTarget
              ? `Reschedule Lesson (${rescheduleTarget.date} ${rescheduleTarget.startTime})`
              : 'Book a Lesson Slot'}
          </CardTitle>
          <CardDescription>
            Car: 45 min · Scooter: 30 min · Refresher: 60 min · Home pickup:{' '}
            {learner.address}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              className="size-4 rounded border"
              checked={womanOnly}
              onChange={(e) => {
                const checked = e.target.checked
                setWomanOnly(checked)
                const firstMatch = instructors.find(
                  (i) =>
                    i.status === 'active' &&
                    !i.isAbsent &&
                    (!checked || i.gender === 'female')
                )
                if (firstMatch) setInstructorId(firstMatch.id)
              }}
            />
            <span>Woman Instructor Preference Only</span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="lb-type">Lesson Type</Label>
              <Select
                id="lb-type"
                value={lessonType}
                onChange={(e) => setLessonType(e.target.value as LessonType)}
              >
                <option value="car">Car (45m)</option>
                <option value="scooter">Scooter (30m)</option>
                <option value="refresher">Refresher (60m)</option>
                <option value="extra">
                  Extra (₹{EXTRA_LESSON_DEFAULT_PRICE})
                </option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lb-date">Date</Label>
              <Input
                id="lb-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lb-time">Start Time (06:00–20:00)</Label>
              <Input
                id="lb-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lb-inst">Instructor</Label>
              <Select
                id="lb-inst"
                value={activeInstructorId}
                onChange={(e) => setInstructorId(e.target.value)}
              >
                {filteredInstructors.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name} ({inst.shift})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lb-veh">Vehicle</Label>
              <Select
                id="lb-veh"
                value={activeVehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
              >
                {vehicles
                  .filter((v) => v.status !== 'under_maintenance')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} ({v.vehicleType})
                    </option>
                  ))}
              </Select>
            </div>
          </div>

          {conflicts.hasConflict && (
            <div className="space-y-1 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="size-4" />
                Slot Unavailable
              </p>
              {conflicts.availabilityConflict && (
                <p>• {conflicts.availabilityConflict}</p>
              )}
              {conflicts.instructorConflict && (
                <p>• {conflicts.instructorConflict}</p>
              )}
              {conflicts.vehicleConflict && <p>• {conflicts.vehicleConflict}</p>}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              disabled={conflicts.hasConflict || saveLesson.isPending}
              onClick={() => void handleBookOrReschedule()}
            >
              <Plus className="size-4" />
              {rescheduleTarget ? 'Confirm Reschedule' : 'Book Lesson Slot'}
            </Button>
            {rescheduleTarget && (
              <Button
                variant="outline"
                onClick={() => setRescheduleTarget(null)}
              >
                Cancel Edit
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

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
                      <Badge variant="outline" className="gap-1">
                        <Calendar className="size-3" />
                        {lesson.date}
                      </Badge>
                      <Badge variant="secondary" className="gap-1 font-mono">
                        <Clock className="size-3" />
                        {formatTimeRange(
                          lesson.startTime,
                          lesson.durationMinutes
                        )}
                      </Badge>
                      <Badge variant="success">1-Day Reminder Active</Badge>
                      {late && (
                        <Badge variant="warning">
                          &lt;3h Window (Late Cancel Counts)
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground">
                      Instructor: {lesson.instructorName} · Vehicle:{' '}
                      {lesson.vehicleRegistration}
                    </p>
                    <p className="flex items-center gap-1 text-muted-foreground">
                      <MapPin className="size-3.5" />
                      {lesson.pickupLocation}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRescheduleTarget(lesson)
                        setDate(lesson.date)
                        setStartTime(lesson.startTime)
                        setInstructorId(lesson.instructorId)
                        setVehicleId(lesson.vehicleId)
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
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}


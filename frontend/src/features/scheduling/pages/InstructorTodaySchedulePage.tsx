import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Play,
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
import { Select } from '@/components/ui/select'
import {
  cacheTodaySchedule,
  getCachedTodaySchedule,
  type CachedScheduleLesson,
} from '@/lib/offline/db'
import {
  useInstructors,
  useScheduledLessons,
  useUpdateLessonStatus,
} from '../hooks/useSchedulingQueries'
import type { ScheduledLessonStatus } from '../types'
import { formatTimeRange } from '../utils/conflictDetection'

const TODAY = '2026-12-19'

const STATUS_BADGE: Record<
  ScheduledLessonStatus,
  { label: string; variant: 'default' | 'warning' | 'success' | 'destructive' }
> = {
  scheduled: { label: 'Scheduled', variant: 'default' },
  in_progress: { label: 'In Progress', variant: 'warning' },
  completed: { label: 'Completed', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'destructive' },
}

export function InstructorTodaySchedulePage() {
  const { data: lessons, isLoading, isError, refetch } = useScheduledLessons()
  const { data: instructors = [] } = useInstructors()
  const updateStatus = useUpdateLessonStatus()

  const [selectedInstructorId, setSelectedInstructorId] = useState('INS-01')
  const [cachedFallback, setCachedFallback] = useState<CachedScheduleLesson[]>(
    []
  )

  const todaysLessons = useMemo(() => {
    if (!lessons) return []
    return lessons
      .filter(
        (l) => l.date === TODAY && l.instructorId === selectedInstructorId
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [lessons, selectedInstructorId])

  useEffect(() => {
    if (todaysLessons.length > 0) {
      const mapped: CachedScheduleLesson[] = todaysLessons.map((l) => ({
        id: l.id,
        timeSlot: formatTimeRange(l.startTime, l.durationMinutes),
        learnerId: l.learnerId,
        learnerName: l.learnerName,
        pickupAddress: l.pickupLocation,
        vehiclePlate: l.vehicleRegistration,
        status: l.status,
      }))
      void cacheTodaySchedule(TODAY, selectedInstructorId, mapped)
    } else if (!navigator.onLine) {
      void getCachedTodaySchedule(TODAY).then((cached) => {
        if (cached && cached.instructorId === selectedInstructorId) {
          setCachedFallback(cached.lessons)
        }
      })
    }
  }, [todaysLessons, selectedInstructorId])

  const activeCount = todaysLessons.filter(
    (l) => l.status !== 'cancelled'
  ).length
  const completedCount = todaysLessons.filter(
    (l) => l.status === 'completed'
  ).length
  const progressPct =
    activeCount > 0 ? Math.round((completedCount / activeCount) * 100) : 0

  if (isLoading) {
    return <LoadingState rows={4} />
  }

  if (isError || !lessons) {
    return (
      <ErrorState
        title="Unable to load today's schedule"
        message="Could not fetch your assigned lessons. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const activeInstructor = instructors.find(
    (i) => i.id === selectedInstructorId
  )

  return (
    <div className="space-y-6">
      {/* Header & Instructor Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Today&apos;s Schedule ({TODAY})
          </h2>
          <p className="text-sm text-muted-foreground">
            {activeInstructor
              ? `${activeInstructor.name} · Shift ${activeInstructor.availableFrom} – ${activeInstructor.availableTo}`
              : 'Assigned driving lessons and pickup details'}
          </p>
        </div>

        <Select
          value={selectedInstructorId}
          onChange={(e) => setSelectedInstructorId(e.target.value)}
          className="w-56"
          aria-label="Select instructor"
        >
          {instructors
            .filter((i) => i.status === 'active')
            .map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name} ({inst.specialization})
              </option>
            ))}
        </Select>
      </div>

      {/* Progress Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Daily Lesson Progress</CardTitle>
              <CardDescription>
                {completedCount} of {activeCount} active lessons completed today
              </CardDescription>
            </div>
            <Badge variant="secondary">{progressPct}% complete</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Lessons List */}
      {todaysLessons.length === 0 && cachedFallback.length > 0 ? (
        <div className="space-y-3">
          <Badge variant="warning">Showing offline cached schedule</Badge>
          {cachedFallback.map((lesson) => (
            <Card key={lesson.id} className="py-4">
              <CardContent className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="font-mono">
                    {lesson.timeSlot}
                  </Badge>
                  <span className="font-semibold">{lesson.learnerName}</span>
                  <Badge variant="secondary" className="capitalize">
                    {lesson.status.replace('_', ' ')}
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  Pickup: {lesson.pickupAddress} · Vehicle: {lesson.vehiclePlate}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : todaysLessons.length === 0 ? (
        <EmptyState
          title="No lessons assigned today"
          description="You have no scheduled lessons for today."
        />
      ) : (
        <div className="space-y-3">
          {todaysLessons.map((lesson) => {
            const badge = STATUS_BADGE[lesson.status]
            return (
              <Card key={lesson.id} className="py-4">
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="gap-1 font-mono">
                        <Clock className="size-3" />
                        {formatTimeRange(
                          lesson.startTime,
                          lesson.durationMinutes
                        )}
                      </Badge>
                      <span className="font-semibold">
                        {lesson.learnerName}
                      </span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <Badge variant="secondary" className="capitalize">
                        {lesson.lessonType} ({lesson.durationMinutes}m)
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="size-3.5" />
                        {lesson.learnerPhone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" />
                        {lesson.pickupLocation}
                      </span>
                      <span className="font-mono">
                        Vehicle: {lesson.vehicleRegistration}
                      </span>
                    </div>

                    {lesson.notes && (
                      <p className="text-xs text-foreground/90">
                        Note: {lesson.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {lesson.status === 'scheduled' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateStatus.mutate({
                            lessonId: lesson.id,
                            status: 'in_progress',
                          })
                        }
                      >
                        <Play className="size-3.5" />
                        Start Lesson
                      </Button>
                    )}
                    {(lesson.status === 'scheduled' ||
                      lesson.status === 'in_progress') && (
                      <>
                        <Button
                          size="sm"
                          onClick={() =>
                            updateStatus.mutate({
                              lessonId: lesson.id,
                              status: 'completed',
                            })
                          }
                        >
                          <CheckCircle2 className="size-3.5" />
                          Complete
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
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}


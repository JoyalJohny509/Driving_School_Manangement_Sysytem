import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  MapPin,
  NotebookPen,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useRole } from '@/context/RoleContext'
import { useQueryClient } from '@tanstack/react-query'
import { officeApi } from '@/features/office/api/officeApi'
import { officeKeys } from '@/features/office/hooks/useOfficeQueries'
import { queueOfflineNote } from '@/lib/offline/db'
import { useOfflineSync } from '@/lib/offline/use-offline-sync'
import {
  cacheTodaySchedule,
  getCachedTodaySchedule,
  type CachedScheduleLesson,
} from '@/lib/offline/db'
import {
  useInstructors,
  useScheduledLessons,
  useUpdateLessonStatus,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import type { ScheduledLesson, ScheduledLessonStatus } from '../types'
import type {
  SkillGrade,
  SkillKey,
} from '@/components/three/SkillRater3D'
import { formatTimeRange } from '../utils/conflictDetection'

const BookingStage3D = lazy(
  () => import('@/components/three/BookingStage3D')
)
const SkillRater3D = lazy(() => import('@/components/three/SkillRater3D'))


const STATUS_BADGE: Record<
  ScheduledLessonStatus,
  {
    label: string
    variant: 'default' | 'warning' | 'success' | 'destructive'
    stripClass: string
  }
> = {
  scheduled: {
    label: 'Upcoming',
    variant: 'default',
    stripClass: 'border-l-2 border-l-status-info',
  },
  in_progress: {
    label: 'In Progress',
    variant: 'warning',
    stripClass: 'border-l-2 border-l-status-warning',
  },
  completed: {
    label: 'Completed',
    variant: 'success',
    stripClass: 'border-l-2 border-l-status-ready',
  },
  cancelled: {
    label: 'Cancelled',
    variant: 'destructive',
    stripClass: 'border-l-2 border-l-status-conflict',
  },
}

const SKILL_ITEMS: SkillKey[] = [
  'Steering',
  'Clutch & Gear',
  'Hill Start',
  'Reverse Parking',
]

const NEXT_GRADE: Record<SkillGrade, SkillGrade> = {
  good: 'practice',
  practice: 'weak',
  weak: 'good',
}

const SKILL_GRADE_SCORE: Record<SkillGrade, number> = {
  good: 5,
  practice: 3,
  weak: 1,
}

function isWithinThreeHours(dateStr: string, startTime: string): boolean {
  const target = new Date(`${dateStr}T${startTime}:00`)
  const diffHours = (target.getTime() - Date.now()) / (1000 * 60 * 60)
  return diffHours > -1 && diffHours < 3
}

export function InstructorTodaySchedulePage() {
  const { role, user } = useRole()
  const queryClient = useQueryClient()
  const { data: lessons, isLoading, isError, refetch } = useScheduledLessons()
  const { data: instructors = [] } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
  const updateStatus = useUpdateLessonStatus()

  const istToday = useMemo(
    () =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
        new Date()
      ),
    []
  )
  const istTomorrow = useMemo(() => {
    const d = new Date(`${istToday}T00:00:00+05:30`)
    d.setDate(d.getDate() + 1)
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d)
  }, [istToday])

  const [selectedInstructorId, setSelectedInstructorId] = useState('')
  const [viewMode, setViewMode] = useState<'today' | 'tomorrow' | 'upcoming' | 'date'>('today')
  const [selectedDate, setSelectedDate] = useState(istToday)

  const canSwitchInstructor = role === 'office' || role === 'owner'
  const effectiveInstructorId = useMemo(() => {
    if (role === 'instructor') {
      return user.instructorId ?? instructors[0]?.id ?? ''
    }
    return selectedInstructorId || instructors[0]?.id || ''
  }, [role, user.instructorId, selectedInstructorId, instructors])
  const [noteTarget, setNoteTarget] = useState<ScheduledLesson | null>(null)
  const [noteText, setNoteText] = useState('')
  const [noteRating, setNoteRating] = useState(4)
  const [skillGrades, setSkillGrades] = useState<Record<SkillKey, SkillGrade>>({
    Steering: 'good',
    'Clutch & Gear': 'practice',
    'Hill Start': 'practice',
    'Reverse Parking': 'good',
  })
  const [cancelTarget, setCancelTarget] = useState<ScheduledLesson | null>(null)
  const [noteSavedMsg, setNoteSavedMsg] = useState<string | null>(null)
  const [, setCachedFallback] = useState<CachedScheduleLesson[]>([])
  const { isOnline, refreshPendingCount, syncNow } = useOfflineSync()

  const todaysLessons = useMemo(() => {
    if (!lessons) return []
    return lessons
      .filter((l) => {
        if (effectiveInstructorId && l.instructorId !== effectiveInstructorId) {
          return false
        }
        if (viewMode === 'upcoming') {
          return l.date >= istToday
        }
        const target =
          viewMode === 'today'
            ? istToday
            : viewMode === 'tomorrow'
              ? istTomorrow
              : selectedDate
        return l.date === target
      })
      .sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
      )
  }, [lessons, effectiveInstructorId, viewMode, selectedDate, istToday, istTomorrow])

  useEffect(() => {
    if (todaysLessons.length > 0 && effectiveInstructorId) {
      const mapped: CachedScheduleLesson[] = todaysLessons.map((l) => ({
        id: l.id,
        timeSlot: formatTimeRange(l.startTime, l.durationMinutes),
        learnerId: l.learnerId,
        learnerName: l.learnerName,
        pickupAddress: l.pickupLocation,
        vehiclePlate: l.vehicleRegistration,
        status: l.status,
      }))
      void cacheTodaySchedule(istToday, effectiveInstructorId, mapped)
    } else if (!navigator.onLine && effectiveInstructorId) {
      void getCachedTodaySchedule(istToday).then((cached) => {
        if (cached && cached.instructorId === effectiveInstructorId) {
          setCachedFallback(cached.lessons)
        }
      })
    }
  }, [todaysLessons, effectiveInstructorId, istToday])

  const activeCount = todaysLessons.filter(
    (l) => l.status !== 'cancelled'
  ).length
  const completedCount = todaysLessons.filter(
    (l) => l.status === 'completed'
  ).length
  const upcomingCount = todaysLessons.filter(
    (l) => l.status === 'scheduled'
  ).length
  const inProgressCount = todaysLessons.filter(
    (l) => l.status === 'in_progress'
  ).length
  const progressPct =
    activeCount > 0 ? Math.round((completedCount / activeCount) * 100) : 0

  const handleSaveOfflineNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!noteTarget) return
    const clientId = crypto.randomUUID()
    const skillRatings: Record<string, number> = { overall: noteRating }
    for (const [skill, grade] of Object.entries(skillGrades)) {
      skillRatings[skill] = SKILL_GRADE_SCORE[grade]
    }
    await queueOfflineNote({
      client_id: clientId,
      clientMutationId: clientId,
      lessonId: noteTarget.id,
      learnerId: noteTarget.learnerId,
      notes: noteText.trim(),
      rating: noteRating,
      skillRatings,
    })
    // Push ratings into live learner mock store & invalidate React Query cache
    // so LearnerProgress3D updates immediately across Learner, Parent & Office views
    officeApi.updateLearnerSkills(noteTarget.learnerId, skillRatings)
    void queryClient.invalidateQueries({ queryKey: officeKeys.learners() })
    void queryClient.invalidateQueries({
      queryKey: officeKeys.learnerDetail(noteTarget.learnerId),
    })
    await refreshPendingCount()
    if (isOnline) {
      await syncNow()
    }
    setNoteSavedMsg(
      isOnline
        ? `Note synced (client_id ${clientId.slice(0, 8)}…)`
        : `Note queued offline (client_id ${clientId.slice(0, 8)}…)`
    )
    setNoteTarget(null)
    setNoteText('')
    setNoteRating(4)
  }

  if (isLoading) {
    return <LoadingState rows={4} />
  }

  if (isError || !lessons) {
    return (
      <ErrorState
        title="Unable to load schedule"
        message="Could not fetch your assigned lessons. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const activeInstructor = instructors.find(
    (i) => i.id === effectiveInstructorId
  )
  const assignedVehicle =
    vehicles.find((v) => v.id === activeInstructor?.assignedVehicleId) ??
    vehicles[0]

  return (
    <div className="space-y-5">
      {/* Slim Toolbar (no duplicate page title) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-sm font-medium text-foreground">
            {activeInstructor?.name ?? user.name}
            <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">
              {viewMode === 'upcoming'
                ? 'Upcoming (IST)'
                : viewMode === 'today'
                  ? istToday
                  : viewMode === 'tomorrow'
                    ? istTomorrow
                    : selectedDate}
              {activeInstructor
                ? ` · Shift ${activeInstructor.availableFrom}–${activeInstructor.availableTo} IST`
                : user.shiftStart && user.shiftEnd
                  ? ` · Shift ${user.shiftStart.slice(0, 5)}–${user.shiftEnd.slice(0, 5)} IST`
                  : ''}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'tomorrow', label: 'Tomorrow' },
                { id: 'upcoming', label: 'Upcoming' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setViewMode(opt.id)}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  viewMode === opt.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Input
            type="date"
            value={
              viewMode === 'tomorrow'
                ? istTomorrow
                : viewMode === 'today'
                  ? istToday
                  : selectedDate
            }
            onChange={(e) => {
              setSelectedDate(e.target.value)
              setViewMode('date')
            }}
            className="h-8 w-36 text-xs"
            aria-label="Filter schedule by date"
          />

          {canSwitchInstructor && (
            <div className="flex items-center gap-2">
              <Label
                htmlFor="instructor-select"
                className="text-xs text-muted-foreground"
              >
                Instructor
              </Label>
              <Select
                id="instructor-select"
                value={effectiveInstructorId}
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
          )}
        </div>
      </div>

      {noteSavedMsg && (
        <div className="rounded-md border border-status-ready-border bg-status-ready-muted px-3.5 py-2 text-xs font-medium text-status-ready-foreground">
          {noteSavedMsg}
        </div>
      )}

      {/* Responsive 2-Column Workspace (8 / 4) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 Columns: Compact Lesson Timeline */}
        <div className="space-y-3 lg:col-span-8">
          {todaysLessons.length === 0 ? (
            <EmptyState
              title="No lessons assigned today"
              description="Select another instructor or check the weekly calendar."
            />
          ) : (
            <Card className="overflow-hidden py-0">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 className="text-sm font-medium text-foreground">
                  Assigned Sessions
                </h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {todaysLessons.length} total · {activeCount} active
                </span>
              </div>
              <div className="divide-y divide-border">
                {todaysLessons.map((lesson) => {
                  const badge = STATUS_BADGE[lesson.status]
                  const hasPickup =
                    lesson.notes?.toLowerCase().includes('pick-up') ||
                    lesson.notes?.toLowerCase().includes('pickup')

                  return (
                    <div
                      key={lesson.id}
                      className={`flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between ${badge.stripClass}`}
                    >
                      <div className="flex min-w-0 items-start gap-4">
                        <div className="w-28 shrink-0 pt-0.5">
                          <p className="inline-flex items-center gap-1 text-xs font-medium text-foreground tabular-nums">
                            <Clock className="size-3 text-muted-foreground" />
                            {formatTimeRange(
                              lesson.startTime,
                              lesson.durationMinutes
                            )}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                            {lesson.durationMinutes} min · {lesson.lessonType}
                          </p>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-foreground">
                              {lesson.learnerName}
                            </span>
                            <Badge variant={badge.variant}>{badge.label}</Badge>
                            {hasPickup && (
                              <Badge variant="outline">Home Pick-up</Badge>
                            )}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {lesson.courseName} ·{' '}
                            <span className="font-mono">
                              {lesson.vehicleRegistration}
                            </span>
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Phone className="size-3" />
                              {lesson.learnerPhone}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3" />
                              {lesson.pickupLocation}
                            </span>
                          </div>
                          {lesson.notes && (
                            <p className="text-xs text-foreground/80">
                              {lesson.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setNoteTarget(lesson)
                            setNoteText(lesson.notes ?? '')
                            setNoteRating(4)
                          }}
                        >
                          <NotebookPen className="size-3.5" />
                          Note
                        </Button>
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
                            Start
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
                              size="icon"
                              variant="ghost"
                              className="size-8 text-muted-foreground hover:text-status-conflict-foreground"
                              aria-label="Cancel lesson"
                              onClick={() => setCancelTarget(lesson)}
                            >
                              <XCircle className="size-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
        </div>

        {/* Right 4 Columns: Shift KPI Card + Assigned Vehicle 3D Preview */}
        <div className="space-y-4 lg:col-span-4">
          <Card className="gap-4 py-5">
            <CardHeader className="px-5 pb-0">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium">
                  Shift Overview
                </CardTitle>
                <Badge variant="secondary" className="tabular-nums">
                  {progressPct}% done
                </Badge>
              </div>
              <CardDescription className="text-xs">
                {activeInstructor?.name ?? 'Instructor'} · Daily completion
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 px-5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-md border border-border bg-background p-2.5">
                  <p className="text-[11px] text-muted-foreground">Done</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {completedCount}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-background p-2.5">
                  <p className="text-[11px] text-muted-foreground">Active</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {inProgressCount}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-background p-2.5">
                  <p className="text-[11px] text-muted-foreground">Next</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {upcomingCount}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {assignedVehicle && (
            <Card className="gap-3 overflow-hidden py-5">
              <CardHeader className="px-5 pb-0">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-medium">
                    Assigned Vehicle
                  </CardTitle>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {assignedVehicle.registrationNumber}
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  {assignedVehicle.model}
                </CardDescription>
              </CardHeader>
              <CardContent className="px-4">
                <Suspense
                  fallback={
                    <Skeleton className="h-[220px] w-full rounded-lg" />
                  }
                >
                  <BookingStage3D
                    compact
                    className="h-[220px] rounded-lg"
                    vehicleType={assignedVehicle.vehicleType}
                    timeOfDay="midday"
                    homePickup={todaysLessons.some((l) =>
                      l.notes?.toLowerCase().includes('pick-up')
                    )}
                  />
                </Suspense>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Offline-Safe Lesson Note Dialog */}
      <Dialog
        open={Boolean(noteTarget)}
        onOpenChange={(open) => {
          if (!open) setNoteTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log Lesson Note</DialogTitle>
            <DialogDescription>
              Saved with a unique UUID client_id so reconnecting never creates
              duplicate records.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveOfflineNote} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="inst-rating">Overall Rating (1–5)</Label>
              <Select
                id="inst-rating"
                value={String(noteRating)}
                onChange={(e) => setNoteRating(Number(e.target.value))}
              >
                <option value="5">5 — Excellent</option>
                <option value="4">4 — Good</option>
                <option value="3">3 — Satisfactory</option>
                <option value="2">2 — Needs Practice</option>
                <option value="1">1 — Beginner</option>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tap-the-Car Skill Rater (Synced with Pills)</Label>
              <Suspense
                fallback={<Skeleton className="h-[210px] w-full rounded-lg" />}
              >
                <SkillRater3D
                  grades={skillGrades}
                  onCycleSkill={(skill) =>
                    setSkillGrades((prev) => ({
                      ...prev,
                      [skill]: NEXT_GRADE[prev[skill]],
                    }))
                  }
                />
              </Suspense>
              <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
                {SKILL_ITEMS.map((skill) => {
                  const current = skillGrades[skill] ?? 'practice'
                  return (
                    <div
                      key={skill}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="text-xs font-medium text-foreground">
                        {skill}
                      </span>
                      <div className="flex gap-1">
                        {(
                          [
                            { id: 'good', label: 'Good' },
                            { id: 'practice', label: 'Needs Practice' },
                            { id: 'weak', label: 'Weak' },
                          ] as const
                        ).map(({ id, label }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              setSkillGrades((prev) => ({
                                ...prev,
                                [skill]: id,
                              }))
                            }
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                              current === id
                                ? id === 'good'
                                  ? 'border-status-ready-border bg-status-ready-muted text-status-ready-foreground'
                                  : id === 'practice'
                                    ? 'border-status-warning-border bg-status-warning-muted text-status-warning-foreground'
                                    : 'border-status-conflict-border bg-status-conflict-muted text-status-conflict-foreground'
                                : 'border-border bg-card text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inst-note">Instructor Notes</Label>
              <Textarea
                id="inst-note"
                required
                placeholder="Skills practised, mirror checks, parking feedback..."
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setNoteTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit">
                {isOnline ? 'Save & Sync' : 'Queue Offline'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Late Cancellation Guardrail Dialog */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Lesson</DialogTitle>
            <DialogDescription>
              {cancelTarget
                ? `${cancelTarget.learnerName} · ${formatTimeRange(
                    cancelTarget.startTime,
                    cancelTarget.durationMinutes
                  )}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {cancelTarget &&
          isWithinThreeHours(cancelTarget.date, cancelTarget.startTime) ? (
            <div className="rounded-md border border-status-warning-border bg-status-warning-muted p-3 text-xs font-medium text-status-warning-foreground">
              This lesson starts in under 3 hours — cancelling now will still
              deduct 1 lesson from the course.
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Cancelling with more than 3 hours notice automatically restores 1
              lesson credit to the learner&apos;s course.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Keep Lesson
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (cancelTarget) {
                  updateStatus.mutate({
                    lessonId: cancelTarget.id,
                    status: 'cancelled',
                  })
                }
                setCancelTarget(null)
              }}
            >
              Confirm Cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

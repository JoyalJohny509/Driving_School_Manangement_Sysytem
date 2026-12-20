import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  CloudOff,
  MapPin,
  NotebookPen,
  Phone,
  Play,
  Wifi,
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
import {
  cacheTodaySchedule,
  queueOfflineNote,
  type CachedScheduleLesson,
} from '@/lib/offline/db'
import { useOfflineSync } from '@/lib/offline/use-offline-sync'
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

type SkillGrade = 'good' | 'practice' | 'weak'
type SkillKey = 'Steering' | 'Clutch & Gear' | 'Hill Start' | 'Reverse Parking'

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

const SKILL_GRADE_SCORE: Record<SkillGrade, number> = {
  good: 5,
  practice: 3,
  weak: 1,
}

const QUICK_CHIPS = [
  'Smooth clutch',
  'Check mirrors',
  'Hill start',
  'Lane discipline',
  'Calm braking',
] as const

function isWithinThreeHours(dateStr: string, startTime: string): boolean {
  const target = new Date(`${dateStr}T${startTime}:00+05:30`)
  const diffHours = (target.getTime() - Date.now()) / (1000 * 60 * 60)
  return diffHours > -1 && diffHours < 3
}

export function InstructorTodaySchedulePage() {
  const { role, user } = useRole()
  const { data: lessons, isLoading, isError, error, refetch } = useScheduledLessons()
  const { data: instructors = [] } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
  const updateStatus = useUpdateLessonStatus()
  const { isOnline, pendingCount, isSyncing, refreshPendingCount, syncNow } =
    useOfflineSync()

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
  const [selectedLessonId, setSelectedLessonId] = useState<string>('')

  const [noteText, setNoteText] = useState('')
  const [noteRating, setNoteRating] = useState(4)
  const [skillGrades, setSkillGrades] = useState<Record<SkillKey, SkillGrade>>({
    Steering: 'good',
    'Clutch & Gear': 'practice',
    'Hill Start': 'practice',
    'Reverse Parking': 'good',
  })
  const [noteError, setNoteError] = useState<string | null>(null)
  const [noteSavedMsg, setNoteSavedMsg] = useState<string | null>(null)
  const [isSavingNote, setIsSavingNote] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<ScheduledLesson | null>(null)

  const canSwitchInstructor = role === 'office' || role === 'owner'
  const effectiveInstructorId = useMemo(() => {
    if (role === 'instructor') {
      return user.instructorId ?? user.id ?? ''
    }
    return selectedInstructorId || instructors[0]?.id || ''
  }, [role, user.instructorId, user.id, selectedInstructorId, instructors])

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

  const selectedLesson = useMemo(
    () =>
      todaysLessons.find((l) => l.id === selectedLessonId) ??
      todaysLessons[0] ??
      null,
    [todaysLessons, selectedLessonId]
  )

  useEffect(() => {
    if (selectedLesson) {
      setNoteText(selectedLesson.notes ?? '')
      setNoteError(null)
      setNoteSavedMsg(null)
    }
  }, [selectedLesson?.id])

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
    }
  }, [todaysLessons, effectiveInstructorId, istToday])

  const activeCount = todaysLessons.filter((l) => l.status !== 'cancelled').length
  const completedCount = todaysLessons.filter((l) => l.status === 'completed').length
  const progressPct =
    activeCount > 0 ? Math.round((completedCount / activeCount) * 100) : 0

  const appendChip = (chip: string) => {
    setNoteText((prev) => {
      const lower = prev.toLowerCase()
      if (lower.includes(chip.toLowerCase())) return prev
      const trimmed = prev.trim()
      return trimmed ? `${trimmed}${trimmed.endsWith('.') ? '' : '.'} ${chip}.` : `${chip}.`
    })
  }

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLesson) return
    if (!noteText.trim()) {
      setNoteError('Please enter a short lesson note or tap a quick feedback chip.')
      return
    }
    setNoteError(null)
    setNoteSavedMsg(null)
    setIsSavingNote(true)
    try {
      const clientId = crypto.randomUUID()
      const skillRatings: Record<string, number> = { overall: noteRating }
      for (const [skill, grade] of Object.entries(skillGrades)) {
        skillRatings[skill] = SKILL_GRADE_SCORE[grade]
      }
      await queueOfflineNote({
        client_id: clientId,
        clientMutationId: clientId,
        lessonId: selectedLesson.id,
        learnerId: selectedLesson.learnerId,
        notes: noteText.trim(),
        rating: noteRating,
        skillRatings,
      })
      await refreshPendingCount()
      if (isOnline) {
        await syncNow()
      }
      setNoteSavedMsg(
        isOnline
          ? `Synced (${clientId.slice(0, 8)}…)`
          : `Queued offline (${clientId.slice(0, 8)}…)`
      )
    } catch (err) {
      setNoteError(
        err instanceof Error ? err.message : 'Unable to save lesson note.'
      )
    } finally {
      setIsSavingNote(false)
    }
  }

  if (isLoading) return <LoadingState rows={4} />
  if (isError || !lessons) {
    return (
      <ErrorState
        title="Unable to load schedule"
        message="Could not fetch your assigned lessons. Please retry."
        error={error}
        onRetry={() => void refetch()}
      />
    )
  }

  const activeInstructor = instructors.find((i) => i.id === effectiveInstructorId)
  const selectedVehicle = selectedLesson
    ? vehicles.find((v) => v.id === selectedLesson.vehicleId) ??
      vehicles.find((v) => v.registrationNumber === selectedLesson.vehicleRegistration)
    : vehicles.find((v) => v.id === activeInstructor?.assignedVehicleId) ?? vehicles[0]

  const syncLabel = !isOnline
    ? `Offline · ${pendingCount} queued`
    : isSyncing
      ? 'Syncing…'
      : pendingCount > 0
        ? `Queued (${pendingCount})`
        : 'Online · Synced'

  return (
    <div className="space-y-4">
      {/* Slim Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-sm font-semibold text-foreground">
            {activeInstructor?.name ?? user.name}
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {viewMode === 'upcoming'
              ? 'Upcoming (IST)'
              : viewMode === 'today'
                ? istToday
                : viewMode === 'tomorrow'
                  ? istTomorrow
                  : selectedDate}
            {' · '}
            {completedCount}/{activeCount} done ({progressPct}%)
          </span>
          <Badge
            variant={!isOnline ? 'warning' : pendingCount > 0 ? 'secondary' : 'success'}
            className="gap-1 text-[11px]"
          >
            {isOnline ? <Wifi className="size-3" /> : <CloudOff className="size-3" />}
            {syncLabel}
          </Badge>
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
            <Select
              id="instructor-select"
              value={effectiveInstructorId}
              onChange={(e) => setSelectedInstructorId(e.target.value)}
              className="h-8 w-52 text-xs"
              aria-label="Select instructor"
            >
              {instructors
                .filter((i) => i.status === 'active')
                .map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))}
            </Select>
          )}
        </div>
      </div>

      {/* Two-Column Desktop Workspace (5 / 7) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Column (~42%): Independently Scrollable Lesson List */}
        <Card className="overflow-hidden py-0 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Sessions ({todaysLessons.length})
            </h2>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {activeCount} active
            </span>
          </div>

          {todaysLessons.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No lessons scheduled"
                description="No assigned lessons found for the selected date."
              />
            </div>
          ) : (
            <div className="max-h-[calc(100vh-14rem)] divide-y divide-border overflow-y-auto">
              {todaysLessons.map((lesson) => {
                const badge = STATUS_BADGE[lesson.status]
                const isSelected = selectedLesson?.id === lesson.id
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setSelectedLessonId(lesson.id)}
                    className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${badge.stripClass} ${
                      isSelected ? 'bg-accent/70' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground tabular-nums">
                          <Clock className="size-3 text-muted-foreground" />
                          {formatTimeRange(lesson.startTime, lesson.durationMinutes)}
                        </span>
                        <Badge variant={badge.variant} className="text-[10px]">
                          {badge.label}
                        </Badge>
                      </div>
                      <p className="truncate text-sm font-medium text-foreground">
                        {lesson.learnerName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        <span className="font-mono">{lesson.vehicleRegistration}</span> ·{' '}
                        {lesson.lessonType}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                      {lesson.date.slice(5)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </Card>

        {/* Right Column (~58%): Selected Lesson + Compact 3D + Streamlined Notes */}
        <div className="space-y-4 lg:col-span-7">
          {!selectedLesson ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              Select a lesson from the list to view vehicle details and log handover notes.
            </Card>
          ) : (
            <>
              {/* Compact Selected-Lesson Header */}
              <Card className="py-3.5">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-foreground">
                        {selectedLesson.learnerName}
                      </h3>
                      <Badge variant={STATUS_BADGE[selectedLesson.status].variant}>
                        {STATUS_BADGE[selectedLesson.status].label}
                      </Badge>
                      {selectedLesson.pickupLocation
                        .toLowerCase()
                        .includes('pickup') && (
                        <Badge variant="outline">Home Pick-up</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="font-mono">{selectedLesson.vehicleRegistration}</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="size-3" />
                        {selectedLesson.learnerPhone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3" />
                        {selectedLesson.pickupLocation}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedLesson.status === 'scheduled' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={updateStatus.isPending}
                        onClick={() =>
                          updateStatus.mutate({
                            lessonId: selectedLesson.id,
                            status: 'in_progress',
                          })
                        }
                      >
                        <Play className="size-3.5" />
                        Start
                      </Button>
                    )}
                    {(selectedLesson.status === 'scheduled' ||
                      selectedLesson.status === 'in_progress') && (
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
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setCancelTarget(selectedLesson)}
                        >
                          <XCircle className="size-3.5" />
                          No-show
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Compact, Contained 3D Vehicle Card */}
              <div className="h-52 w-full overflow-hidden rounded-xl border border-border bg-card">
                <Suspense fallback={<Skeleton className="h-52 w-full" />}>
                  <BookingStage3D
                    compact
                    className="h-52 w-full"
                    vehicleType={
                      selectedVehicle?.vehicleType ??
                      (selectedLesson.lessonType === 'scooter' ? 'scooter' : 'car')
                    }
                    timeOfDay="midday"
                    homePickup={selectedLesson.pickupLocation
                      .toLowerCase()
                      .includes('pickup')}
                    label={selectedLesson.vehicleRegistration}
                  />
                </Suspense>
              </div>

              {/* Streamlined Notes & Handover Panel */}
              <Card className="py-4">
                <CardHeader className="px-4 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                        <NotebookPen className="size-4 text-primary" />
                        Notes &amp; Skill Handover
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Saved with idempotent UUID <code>client_id</code> for offline safety.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="px-4">
                  <form onSubmit={handleSaveNote} className="space-y-4">
                    {/* Large Thumb-Friendly 1–5 Pill Rating Buttons */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">Overall Rating</Label>
                      <div className="flex gap-2">
                        {[1, 2, 3, 4, 5].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setNoteRating(num)}
                            className={`flex h-9 w-11 items-center justify-center rounded-full border text-sm font-semibold tabular-nums transition-colors ${
                              noteRating === num
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border bg-background text-foreground hover:bg-muted'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Skill Grades */}
                    <div className="grid gap-2 rounded-lg border border-border bg-muted/25 p-3 sm:grid-cols-2">
                      {SKILL_ITEMS.map((skill) => {
                        const current = skillGrades[skill]
                        return (
                          <div
                            key={skill}
                            className="flex flex-wrap items-center justify-between gap-1.5"
                          >
                            <span className="text-xs font-medium">{skill}</span>
                            <div className="flex gap-1">
                              {(
                                [
                                  { id: 'good', label: 'Good' },
                                  { id: 'practice', label: 'Practice' },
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

                    {/* One-Tap Quick Feedback Chips */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">Quick Feedback</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_CHIPS.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => appendChip(chip)}
                            className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-muted"
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="inst-note" className="text-xs">
                        Instructor Notes
                      </Label>
                      <Textarea
                        id="inst-note"
                        rows={3}
                        placeholder="Tap a quick feedback chip or type lesson notes..."
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                      />
                    </div>

                    {noteError && (
                      <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        {noteError}
                      </div>
                    )}
                    {noteSavedMsg && (
                      <div className="rounded-md border border-status-ready-border bg-status-ready-muted px-3 py-2 text-xs font-medium text-status-ready-foreground">
                        {noteSavedMsg}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <Button type="submit" disabled={isSavingNote}>
                        {isSavingNote
                          ? 'Saving…'
                          : isOnline
                            ? 'Save & Sync Note'
                            : 'Queue Offline Note'}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* Cancellation Guardrail Dialog */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel / Mark No-show</DialogTitle>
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
              Cancelling with more than 3 hours notice restores 1 lesson credit
              to the learner&apos;s course.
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
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

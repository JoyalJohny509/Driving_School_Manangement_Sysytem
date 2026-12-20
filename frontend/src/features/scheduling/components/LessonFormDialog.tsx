import { useEffect, useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, ShieldAlert } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { WorkflowStepper } from '@/components/shared/WorkflowStepper'
import { Button } from '@/components/ui/button'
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
import { Textarea } from '@/components/ui/textarea'
import type { Enrollment } from '@/features/office/enrollmentTypes'
import { useCourses, useLearners } from '@/features/office/hooks/useOfficeQueries'
import { ApiError } from '@/lib/api/client'
import {
  useInstructors,
  useSaveLesson,
  useScheduledLessons,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import { lessonFormSchema, type LessonFormValues } from '../schemas'
import type { LessonType, ScheduledLesson } from '../types'
import {
  detectSchedulingConflicts,
  EXTRA_LESSON_DEFAULT_PRICE,
  findAlternativeSuggestions,
} from '../utils/conflictDetection'

interface LessonFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  rescheduleLesson?: ScheduledLesson | null
  defaultEnrollment?: Enrollment | null
  defaultDate?: string
  defaultStartTime?: string
  defaultInstructorId?: string
  defaultVehicleId?: string
  onConflictError?: (message: string) => void
}

export function LessonFormDialog({
  open,
  onOpenChange,
  rescheduleLesson,
  defaultEnrollment,
  defaultDate = new Date().toISOString().split('T')[0],
  defaultStartTime = '09:00',
  defaultInstructorId,
  defaultVehicleId,
  onConflictError,
}: LessonFormDialogProps) {
  const { data: learners = [] } = useLearners()
  const { data: courses = [] } = useCourses()
  const { data: instructors = [] } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
  const { data: lessons = [] } = useScheduledLessons()
  const saveLesson = useSaveLesson()
  const [slotHint, setSlotHint] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LessonFormValues>({
    resolver: zodResolver(lessonFormSchema),
    defaultValues: {
      learnerId: '',
      instructorId: '',
      vehicleId: '',
      courseId: '',
      lessonType: 'car',
      date: defaultDate,
      startTime: '09:00',
      durationMinutes: 45,
      pickupLocation: '',
      notes: '',
    },
  })

  useEffect(() => {
    if (!open) return
    saveLesson.reset()
    setSlotHint(null)
    if (rescheduleLesson) {
      reset({
        learnerId: rescheduleLesson.learnerId,
        instructorId: rescheduleLesson.instructorId,
        vehicleId: rescheduleLesson.vehicleId,
        courseId: rescheduleLesson.courseId,
        lessonType: rescheduleLesson.lessonType,
        date: rescheduleLesson.date,
        startTime: rescheduleLesson.startTime,
        durationMinutes: rescheduleLesson.durationMinutes,
        pickupLocation: rescheduleLesson.pickupLocation,
        notes: rescheduleLesson.notes ?? '',
      })
    } else if (defaultEnrollment) {
      const targetType: LessonType =
        defaultEnrollment.vehicleType === 'two-wheeler' ? 'scooter' : 'car'
      const firstActiveInst = instructors.find((i) => i.status === 'active')
      const matchingVeh =
        vehicles.find(
          (v) =>
            v.vehicleType === targetType && v.status !== 'under_maintenance'
        ) ?? vehicles.find((v) => v.status !== 'under_maintenance')
      reset({
        learnerId: defaultEnrollment.learnerId,
        instructorId: firstActiveInst?.id ?? '',
        vehicleId: matchingVeh?.id ?? '',
        courseId: defaultEnrollment.courseId,
        lessonType: targetType,
        date: defaultDate,
        startTime: '09:00',
        durationMinutes: targetType === 'scooter' ? 30 : 45,
        pickupLocation: defaultEnrollment.pickupLocation,
        notes: '',
      })
    } else {
      const firstActiveInst = instructors.find((i) => i.status === 'active')
      const firstAvailVeh =
        vehicles.find(
          (v) =>
            v.id === firstActiveInst?.assignedVehicleId &&
            v.vehicleType === 'car' &&
            v.status !== 'under_maintenance'
        ) ??
        vehicles.find(
          (v) => v.vehicleType === 'car' && v.status !== 'under_maintenance'
        ) ??
        vehicles.find((v) => v.status !== 'under_maintenance')
      reset({
        learnerId: learners[0]?.id ?? '',
        instructorId: defaultInstructorId || firstActiveInst?.id || '',
        vehicleId: defaultVehicleId || firstAvailVeh?.id || '',
        courseId: courses[0]?.id ?? '',
        lessonType: 'car',
        date: defaultDate,
        startTime: defaultStartTime || '09:00',
        durationMinutes: 45,
        pickupLocation: learners[0]?.address ?? '',
        notes: '',
      })
    }
  }, [open, rescheduleLesson, defaultEnrollment, defaultDate, defaultStartTime, defaultInstructorId, defaultVehicleId, instructors, vehicles, learners, reset])

  const selectedLearnerId = useWatch({ control, name: 'learnerId' })
  const selectedLessonType = useWatch({ control, name: 'lessonType' })
  const selectedDate = useWatch({ control, name: 'date' })
  const selectedStartTime = useWatch({ control, name: 'startTime' })
  const selectedDuration = Number(
    useWatch({ control, name: 'durationMinutes' }) || 45
  )
  const selectedInstructorId = useWatch({ control, name: 'instructorId' })
  const selectedVehicleId = useWatch({ control, name: 'vehicleId' })

  useEffect(() => {
    if (!open || rescheduleLesson) return
    const learner = learners.find((l) => l.id === selectedLearnerId)
    if (learner) {
      setValue('pickupLocation', learner.address, { shouldValidate: true })
    }
  }, [open, rescheduleLesson, selectedLearnerId, learners, setValue])

  const handleLessonTypeChange = (nextType: LessonType) => {
    setValue('lessonType', nextType)
    if (nextType === 'car' || nextType === 'extra') {
      setValue('durationMinutes', 45)
    } else if (nextType === 'scooter') {
      setValue('durationMinutes', 30)
    } else {
      setValue('durationMinutes', 60)
    }
  }

  const conflicts = useMemo(() => {
    if (
      !selectedDate ||
      !selectedStartTime ||
      !selectedInstructorId ||
      !selectedVehicleId
    ) {
      return {
        hasConflict: false,
        instructorConflict: null,
        vehicleConflict: null,
        availabilityConflict: null,
      }
    }
    return detectSchedulingConflicts(
      {
        date: selectedDate,
        startTime: selectedStartTime,
        durationMinutes: selectedDuration,
        instructorId: selectedInstructorId,
        vehicleId: selectedVehicleId,
        ignoreLessonId: rescheduleLesson?.id,
      },
      lessons,
      instructors,
      vehicles
    )
  }, [
    selectedDate,
    selectedStartTime,
    selectedDuration,
    selectedInstructorId,
    selectedVehicleId,
    rescheduleLesson?.id,
    lessons,
    instructors,
    vehicles,
  ])

  const selectedLearner = learners.find((l) => l.id === selectedLearnerId)
  void selectedLearner
  void findAlternativeSuggestions

  const onSubmit = async (values: LessonFormValues) => {
    if (conflicts.hasConflict || saveLesson.isPending) return
    try {
      await saveLesson.mutateAsync({
        values,
        rescheduleId: rescheduleLesson?.id,
      })
      saveLesson.reset()
      onOpenChange(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        onConflictError?.(err.message)
      }
      // Displayed via saveLesson.error banner below
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {rescheduleLesson ? 'Reschedule Lesson' : 'Schedule New Lesson'}
          </DialogTitle>
          <DialogDescription>
            Car lessons default to 45 mins, scooter lessons to 30 mins, and
            refresher lessons are configurable.
          </DialogDescription>
        </DialogHeader>

        <WorkflowStepper currentStep={4} />

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sch-learner">Learner *</Label>
              <Select
                id="sch-learner"
                aria-invalid={Boolean(errors.learnerId)}
                {...register('learnerId')}
              >
                <option value="">-- Select Learner --</option>
                {learners.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullName} ({l.id})
                  </option>
                ))}
              </Select>
              {errors.learnerId && (
                <p className="text-xs text-destructive">
                  {errors.learnerId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sch-course">Course *</Label>
              <Select
                id="sch-course"
                aria-invalid={Boolean(errors.courseId)}
                {...register('courseId')}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sch-instructor">Instructor *</Label>
              <Select
                id="sch-instructor"
                aria-invalid={Boolean(errors.instructorId)}
                {...register('instructorId')}
              >
                <option value="">-- Select Instructor --</option>
                {instructors.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name} ({inst.availableFrom}–{inst.availableTo})
                    {inst.status === 'inactive' ? ' [Inactive]' : ''}
                  </option>
                ))}
              </Select>
              {errors.instructorId && (
                <p className="text-xs text-destructive">
                  {errors.instructorId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sch-vehicle">Vehicle *</Label>
              <Select
                id="sch-vehicle"
                aria-invalid={Boolean(errors.vehicleId)}
                {...register('vehicleId')}
              >
                <option value="">-- Select Vehicle --</option>
                {vehicles
                  .filter((veh) =>
                    selectedLessonType === 'refresher'
                      ? true
                      : veh.vehicleType === selectedLessonType
                  )
                  .map((veh) => (
                    <option key={veh.id} value={veh.id}>
                      {veh.registrationNumber} — {veh.model} (
                      {veh.status.replace('_', ' ')})
                    </option>
                  ))}
              </Select>
              {errors.vehicleId && (
                <p className="text-xs text-destructive">
                  {errors.vehicleId.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="sch-type">Lesson Type *</Label>
              <Select
                id="sch-type"
                value={selectedLessonType}
                onChange={(e) =>
                  handleLessonTypeChange(e.target.value as LessonType)
                }
              >
                <option value="car">Car (45m)</option>
                <option value="scooter">Scooter (30m)</option>
                <option value="refresher">Refresher (60m)</option>
                <option value="extra">
                  Extra Lesson (₹{EXTRA_LESSON_DEFAULT_PRICE})
                </option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sch-date">Date *</Label>
              <Input
                id="sch-date"
                type="date"
                aria-invalid={Boolean(errors.date)}
                {...register('date')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sch-time">Start Time *</Label>
              <Input
                id="sch-time"
                type="time"
                aria-invalid={Boolean(errors.startTime)}
                {...register('startTime')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sch-duration">Auto Duration</Label>
              <Input
                id="sch-duration"
                readOnly
                value={`${selectedDuration} min`}
                className="bg-muted/50 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sch-pickup">Home Pickup Location *</Label>
            <Input
              id="sch-pickup"
              placeholder="Indiranagar 12th Main, Bengaluru"
              aria-invalid={Boolean(errors.pickupLocation)}
              {...register('pickupLocation')}
            />
            {errors.pickupLocation && (
              <p className="text-xs text-destructive">
                {errors.pickupLocation.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sch-notes">Lesson Notes</Label>
            <Textarea
              id="sch-notes"
              placeholder="Focus areas, pickup landmark, etc."
              {...register('notes')}
            />
          </div>

          {/* Conflict Prevention Alerts with 1-Click Fix */}
          {conflicts.hasConflict && (
            <div className="space-y-2 rounded-lg border border-status-conflict-border bg-status-conflict-muted p-3 text-xs text-status-conflict-foreground">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="size-4" />
                {vehicles.find((v) => v.id === selectedVehicleId)
                  ?.registrationNumber ?? 'Selected vehicle'}{' '}
                or instructor is already booked for {selectedStartTime}
              </div>
              {conflicts.availabilityConflict && (
                <p>• {conflicts.availabilityConflict}</p>
              )}
              {conflicts.instructorConflict && (
                <p>• {conflicts.instructorConflict}</p>
              )}
              {conflicts.vehicleConflict && <p>• {conflicts.vehicleConflict}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="bg-card text-foreground"
                  onClick={() => {
                    setSlotHint(null)
                    const alt = vehicles.find((v) => {
                      if (v.id === selectedVehicleId) return false
                      if (v.status === 'under_maintenance') return false
                      if (
                        selectedLessonType !== 'refresher' &&
                        v.vehicleType !== selectedLessonType
                      ) {
                        return false
                      }
                      const test = detectSchedulingConflicts(
                        {
                          date: selectedDate,
                          startTime: selectedStartTime,
                          durationMinutes: selectedDuration,
                          instructorId: selectedInstructorId,
                          vehicleId: v.id,
                          ignoreLessonId: rescheduleLesson?.id,
                        },
                        lessons,
                        instructors,
                        vehicles
                      )
                      return !test.vehicleConflict
                    })
                    if (alt) {
                      setValue('vehicleId', alt.id, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    } else {
                      setSlotHint(
                        'No other available vehicle of this type for this time slot.'
                      )
                    }
                  }}
                >
                  Pick Next Available Vehicle
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="bg-card text-foreground"
                  onClick={() => {
                    setSlotHint(null)
                    if (conflicts.availabilityConflict) {
                      setSlotHint(
                        'Selected instructor or vehicle is unavailable. Please switch instructor/vehicle first.'
                      )
                      return
                    }
                    const stepMins = Math.max(15, selectedDuration)
                    const maxStartMins = 20 * 60 - selectedDuration
                    const parts = selectedStartTime.split(':').map(Number)
                    const currentStartMins =
                      (Number.isFinite(parts[0]) ? parts[0] : 9) * 60 +
                      (Number.isFinite(parts[1]) ? parts[1] : 0)
                    const baseDate = new Date(`${selectedDate}T00:00:00`)

                    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
                      const d = new Date(baseDate)
                      d.setDate(baseDate.getDate() + dayOffset)
                      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                      const startMins =
                        dayOffset === 0 ? currentStartMins + stepMins : 6 * 60

                      for (
                        let mins = Math.max(6 * 60, startMins);
                        mins <= maxStartMins;
                        mins += stepMins
                      ) {
                        const hh = String(Math.floor(mins / 60)).padStart(2, '0')
                        const mm = String(mins % 60).padStart(2, '0')
                        const cand = `${hh}:${mm}`
                        const test = detectSchedulingConflicts(
                          {
                            date: dateStr,
                            startTime: cand,
                            durationMinutes: selectedDuration,
                            instructorId: selectedInstructorId,
                            vehicleId: selectedVehicleId,
                            ignoreLessonId: rescheduleLesson?.id,
                          },
                          lessons,
                          instructors,
                          vehicles
                        )
                        if (!test.hasConflict) {
                          setValue('date', dateStr, {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                          setValue('startTime', cand, {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                          return
                        }
                      }
                    }
                    setSlotHint(
                      'No free slot found in the next 7 days for this instructor and vehicle.'
                    )
                  }}
                >
                  Pick Next Available Slot
                </Button>
              </div>
              {slotHint && (
                <p className="text-[11px] font-medium text-foreground">
                  {slotHint}
                </p>
              )}
            </div>
          )}

          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldAlert className="size-3.5" />
            Frontend conflict checks provide instant feedback; backend APIs
            enforce final atomic double-booking prevention.
          </p>

          {saveLesson.isError && (
            <div className="rounded-lg border border-status-conflict/30 bg-status-conflict-muted p-3 text-xs text-status-conflict-foreground">
              {saveLesson.error instanceof ApiError
                ? `HTTP ${saveLesson.error.status} (${saveLesson.error.code}): ${saveLesson.error.message}`
                : saveLesson.error instanceof Error
                  ? saveLesson.error.message
                  : 'Failed to save lesson.'}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                conflicts.hasConflict || isSubmitting || saveLesson.isPending
              }
            >
              {saveLesson.isPending
                ? 'Saving...'
                : rescheduleLesson
                  ? 'Confirm Reschedule'
                  : 'Schedule Lesson'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


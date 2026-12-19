import { useEffect, useMemo } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, ShieldAlert } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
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
import { ENROLLMENT_COURSES } from '@/features/office/enrollmentSchemas'
import { useLearners } from '@/features/office/hooks/useOfficeQueries'
import {
  useInstructors,
  useSaveLesson,
  useScheduledLessons,
  useVehicles,
} from '../hooks/useSchedulingQueries'
import { lessonFormSchema, type LessonFormValues } from '../schemas'
import type { LessonType, ScheduledLesson } from '../types'
import { detectSchedulingConflicts } from '../utils/conflictDetection'

interface LessonFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  rescheduleLesson?: ScheduledLesson | null
  defaultDate?: string
}

export function LessonFormDialog({
  open,
  onOpenChange,
  rescheduleLesson,
  defaultDate = '2026-12-19',
}: LessonFormDialogProps) {
  const { data: learners = [] } = useLearners()
  const { data: instructors = [] } = useInstructors()
  const { data: vehicles = [] } = useVehicles()
  const { data: lessons = [] } = useScheduledLessons()
  const saveLesson = useSaveLesson()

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
      courseId: ENROLLMENT_COURSES[0].id,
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
    } else {
      const firstActiveInst = instructors.find((i) => i.status === 'active')
      const firstAvailVeh =
        vehicles.find((v) => v.id === firstActiveInst?.assignedVehicleId) ??
        vehicles.find((v) => v.status !== 'under_maintenance')
      reset({
        learnerId: learners[0]?.id ?? '',
        instructorId: firstActiveInst?.id ?? '',
        vehicleId: firstAvailVeh?.id ?? '',
        courseId: ENROLLMENT_COURSES[0].id,
        lessonType: 'car',
        date: defaultDate,
        startTime: '09:00',
        durationMinutes: 45,
        pickupLocation: learners[0]?.address ?? '',
        notes: '',
      })
    }
  }, [open, rescheduleLesson, defaultDate, instructors, vehicles, learners, reset])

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
    if (nextType === 'car') {
      setValue('durationMinutes', 45)
    } else if (nextType === 'scooter') {
      setValue('durationMinutes', 30)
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

  const onSubmit = async (values: LessonFormValues) => {
    if (conflicts.hasConflict) return
    await saveLesson.mutateAsync({
      values,
      rescheduleId: rescheduleLesson?.id,
    })
    onOpenChange(false)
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
                {ENROLLMENT_COURSES.map((c) => (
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
                {vehicles.map((veh) => (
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
                <option value="refresher">Refresher</option>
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
              <Label htmlFor="sch-duration">Duration (min) *</Label>
              <Input
                id="sch-duration"
                type="number"
                readOnly={selectedLessonType !== 'refresher'}
                className={
                  selectedLessonType !== 'refresher' ? 'bg-muted/50' : ''
                }
                aria-invalid={Boolean(errors.durationMinutes)}
                {...register('durationMinutes', { valueAsNumber: true })}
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

          {/* Conflict Prevention Alerts */}
          {conflicts.hasConflict && (
            <div className="space-y-1.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="size-4" />
                Scheduling Conflict Detected
              </div>
              {conflicts.availabilityConflict && (
                <p>• {conflicts.availabilityConflict}</p>
              )}
              {conflicts.instructorConflict && (
                <p>• {conflicts.instructorConflict}</p>
              )}
              {conflicts.vehicleConflict && <p>• {conflicts.vehicleConflict}</p>}
            </div>
          )}

          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldAlert className="size-3.5" />
            Frontend conflict checks provide instant feedback; backend APIs
            enforce final atomic double-booking prevention.
          </p>

          {saveLesson.isError && (
            <p className="text-xs text-destructive">
              {saveLesson.error instanceof Error
                ? saveLesson.error.message
                : 'Failed to save lesson.'}
            </p>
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


import type { FleetVehicle, Instructor, ScheduledLesson } from '../types'

export const WORKING_HOURS_START = '06:00'
export const WORKING_HOURS_END = '20:00'
export const EXTRA_LESSON_DEFAULT_PRICE = 450

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return 0
  return h * 60 + m
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatTimeRange(startTime: string, durationMinutes: number): string {
  const endTime = minutesToTime(timeToMinutes(startTime) + durationMinutes)
  return `${startTime} – ${endTime}`
}

export function isLateCancellation(
  lessonDate: string,
  startTime: string,
  now: Date = new Date()
): boolean {
  const [y, m, d] = lessonDate.split('-').map(Number)
  const [hh, mm] = startTime.split(':').map(Number)
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return false
  const lessonStart = new Date(y, m - 1, d, hh, mm, 0)
  const diffHours = (lessonStart.getTime() - now.getTime()) / (1000 * 60 * 60)
  return diffHours >= 0 && diffHours < 3
}

export interface ConflictCheckInput {
  date: string
  startTime: string
  durationMinutes: number
  instructorId: string
  vehicleId: string
  ignoreLessonId?: string
}

export interface ConflictResult {
  hasConflict: boolean
  instructorConflict: string | null
  vehicleConflict: string | null
  availabilityConflict: string | null
}

/**
 * Frontend conflict detection for immediate UX feedback.
 * Backend APIs must still enforce atomic locking and final overlap validation.
 */
export function detectSchedulingConflicts(
  input: ConflictCheckInput,
  lessons: ScheduledLesson[],
  instructors: Instructor[],
  vehicles: FleetVehicle[]
): ConflictResult {
  const startMin = timeToMinutes(input.startTime)
  const endMin = startMin + input.durationMinutes

  let availabilityConflict: string | null = null
  const workStart = timeToMinutes(WORKING_HOURS_START)
  const workEnd = timeToMinutes(WORKING_HOURS_END)
  if (startMin < workStart || endMin > workEnd) {
    availabilityConflict = `Lessons must be within school working hours (${WORKING_HOURS_START} – ${WORKING_HOURS_END}).`
  }

  const instructor = instructors.find((i) => i.id === input.instructorId)
  if (instructor) {
    if (instructor.status !== 'active') {
      availabilityConflict = `${instructor.name} is currently inactive.`
    } else if (instructor.isAbsent) {
      availabilityConflict = `${instructor.name} is marked absent. Select an alternative instructor.`
    } else {
      const availStart = timeToMinutes(instructor.availableFrom)
      const availEnd = timeToMinutes(instructor.availableTo)
      if (startMin < availStart || endMin > availEnd) {
        availabilityConflict = `${instructor.name} (${instructor.shift} shift) is only available between ${instructor.availableFrom} and ${instructor.availableTo}.`
      }
      if (input.date) {
        const [y, m, d] = input.date.split('-').map(Number)
        if (y && m && d) {
          const dayOfWeek = new Date(y, m - 1, d).getDay()
          if (!instructor.workingDays.includes(dayOfWeek)) {
            availabilityConflict = `${instructor.name} does not work on the selected day.`
          }
        }
      }
    }
  }

  let instructorConflict: string | null = null
  let vehicleConflict: string | null = null

  const vehicle = vehicles.find((v) => v.id === input.vehicleId)
  if (vehicle && vehicle.status === 'under_maintenance') {
    vehicleConflict = `${vehicle.registrationNumber} (${vehicle.model}) is currently under maintenance.`
  }

  const sameDayLessons = lessons.filter(
    (l) =>
      l.date === input.date &&
      (l.status === 'scheduled' || l.status === 'in_progress') &&
      l.id !== input.ignoreLessonId
  )

  for (const existing of sameDayLessons) {
    const existingStart = timeToMinutes(existing.startTime)
    const existingEnd = existingStart + existing.durationMinutes
    const overlaps = startMin < existingEnd && endMin > existingStart
    if (!overlaps) continue

    if (existing.instructorId === input.instructorId && !instructorConflict) {
      instructorConflict = `${existing.instructorName} already has a lesson with ${existing.learnerName} (${formatTimeRange(existing.startTime, existing.durationMinutes)}).`
    }

    if (existing.vehicleId === input.vehicleId && !vehicleConflict) {
      vehicleConflict = `${existing.vehicleRegistration} is already booked for ${existing.learnerName} (${formatTimeRange(existing.startTime, existing.durationMinutes)}).`
    }
  }

  return {
    hasConflict: Boolean(
      instructorConflict || vehicleConflict || availabilityConflict
    ),
    instructorConflict,
    vehicleConflict,
    availabilityConflict,
  }
}

export function findAlternativeSuggestions(
  input: Omit<ConflictCheckInput, 'instructorId' | 'vehicleId'>,
  lessons: ScheduledLesson[],
  instructors: Instructor[],
  vehicles: FleetVehicle[],
  preferWomanInstructor = false
): {
  alternativeInstructors: Instructor[]
  alternativeVehicles: FleetVehicle[]
} {
  const alternativeInstructors = instructors.filter((inst) => {
    if (inst.status !== 'active' || inst.isAbsent) return false
    if (preferWomanInstructor && inst.gender !== 'female') return false
    const result = detectSchedulingConflicts(
      {
        ...input,
        instructorId: inst.id,
        vehicleId: inst.assignedVehicleId ?? vehicles[0]?.id ?? '',
      },
      lessons,
      instructors,
      vehicles
    )
    return !result.instructorConflict && !result.availabilityConflict
  })

  const alternativeVehicles = vehicles.filter((veh) => {
    if (veh.status === 'under_maintenance') return false
    const result = detectSchedulingConflicts(
      {
        ...input,
        instructorId: alternativeInstructors[0]?.id ?? instructors[0]?.id ?? '',
        vehicleId: veh.id,
      },
      lessons,
      instructors,
      vehicles
    )
    return !result.vehicleConflict
  })

  return { alternativeInstructors, alternativeVehicles }
}

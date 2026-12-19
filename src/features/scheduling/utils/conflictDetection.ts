import type { FleetVehicle, Instructor, ScheduledLesson } from '../types'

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
  const instructor = instructors.find((i) => i.id === input.instructorId)
  if (instructor) {
    if (instructor.status !== 'active') {
      availabilityConflict = `${instructor.name} is currently inactive.`
    } else {
      const availStart = timeToMinutes(instructor.availableFrom)
      const availEnd = timeToMinutes(instructor.availableTo)
      if (startMin < availStart || endMin > availEnd) {
        availabilityConflict = `${instructor.name} is only available between ${instructor.availableFrom} and ${instructor.availableTo}.`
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
      l.status !== 'cancelled' &&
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


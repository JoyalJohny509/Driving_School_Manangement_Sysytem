import { ENROLLMENT_COURSES } from '@/features/office/enrollmentSchemas'
import { INITIAL_LEARNERS } from '@/features/office/data/mockOfficeData'
import { apiRequest, USE_MOCKS } from '@/lib/api/client'
import {
  INITIAL_FLEET_VEHICLES,
  INITIAL_INSTRUCTORS,
  INITIAL_SCHEDULED_LESSONS,
} from '../data/mockSchedulingData'
import type { InstructorFormValues, LessonFormValues } from '../schemas'
import type {
  FleetVehicle,
  Instructor,
  InstructorStatus,
  ScheduledLesson,
  ScheduledLessonStatus,
  VehicleStatus,
} from '../types'
import { detectSchedulingConflicts } from '../utils/conflictDetection'

let instructorsStore: Instructor[] = [...INITIAL_INSTRUCTORS]
let vehiclesStore: FleetVehicle[] = [...INITIAL_FLEET_VEHICLES]
let lessonsStore: ScheduledLesson[] = [...INITIAL_SCHEDULED_LESSONS]

const delay = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

export const schedulingApi = {
  async getInstructors(): Promise<Instructor[]> {
    if (!USE_MOCKS) {
      return apiRequest<Instructor[]>('/office/instructors')
    }
    await delay()
    return [...instructorsStore]
  },

  async saveInstructor(
    values: InstructorFormValues,
    editingId?: string
  ): Promise<Instructor> {
    if (!USE_MOCKS) {
      return editingId
        ? apiRequest<Instructor>(`/office/instructors/${editingId}`, {
            method: 'PUT',
            body: values,
          })
        : apiRequest<Instructor>('/office/instructors', {
            method: 'POST',
            body: values,
          })
    }
    await delay()

    const assignedVehicleId = values.assignedVehicleId || null

    if (editingId) {
      const existing = instructorsStore.find((i) => i.id === editingId)
      if (!existing) throw new Error('Instructor not found')
      const updated: Instructor = {
        ...existing,
        ...values,
        assignedVehicleId,
      }
      instructorsStore = instructorsStore.map((i) =>
        i.id === editingId ? updated : i
      )
      return updated
    }

    const nextNum = 1 + instructorsStore.length
    const created: Instructor = {
      id: `INS-0${nextNum}`,
      name: values.name,
      phone: values.phone,
      email: values.email,
      specialization: values.specialization,
      assignedVehicleId,
      availableFrom: values.availableFrom,
      availableTo: values.availableTo,
      workingDays: [1, 2, 3, 4, 5, 6],
      status: values.status,
    }
    instructorsStore = [created, ...instructorsStore]
    return created
  },

  async updateInstructorStatus(
    instructorId: string,
    status: InstructorStatus
  ): Promise<Instructor> {
    if (!USE_MOCKS) {
      return apiRequest<Instructor>(`/office/instructors/${instructorId}`, {
        method: 'PATCH',
        body: { status },
      })
    }
    await delay(80)
    const existing = instructorsStore.find((i) => i.id === instructorId)
    if (!existing) throw new Error('Instructor not found')
    const updated: Instructor = { ...existing, status }
    instructorsStore = instructorsStore.map((i) =>
      i.id === instructorId ? updated : i
    )
    return updated
  },

  async getVehicles(): Promise<FleetVehicle[]> {
    if (!USE_MOCKS) {
      return apiRequest<FleetVehicle[]>('/office/vehicles')
    }
    await delay()
    return [...vehiclesStore]
  },

  async updateVehicle(
    vehicleId: string,
    patch: { status?: VehicleStatus; assignedInstructorId?: string | null }
  ): Promise<FleetVehicle> {
    if (!USE_MOCKS) {
      return apiRequest<FleetVehicle>(`/office/vehicles/${vehicleId}`, {
        method: 'PATCH',
        body: patch,
      })
    }
    await delay(80)
    const existing = vehiclesStore.find((v) => v.id === vehicleId)
    if (!existing) throw new Error('Vehicle not found')
    const updated: FleetVehicle = {
      ...existing,
      ...patch,
    }
    vehiclesStore = vehiclesStore.map((v) =>
      v.id === vehicleId ? updated : v
    )

    if (patch.assignedInstructorId !== undefined) {
      instructorsStore = instructorsStore.map((inst) => {
        if (inst.id === patch.assignedInstructorId) {
          return { ...inst, assignedVehicleId: vehicleId }
        }
        if (inst.assignedVehicleId === vehicleId) {
          return { ...inst, assignedVehicleId: null }
        }
        return inst
      })
    }

    return updated
  },

  async getLessons(): Promise<ScheduledLesson[]> {
    if (!USE_MOCKS) {
      return apiRequest<ScheduledLesson[]>('/office/lessons')
    }
    await delay()
    return [...lessonsStore]
  },

  async saveLesson(
    values: LessonFormValues,
    rescheduleId?: string
  ): Promise<ScheduledLesson> {
    if (!USE_MOCKS) {
      return rescheduleId
        ? apiRequest<ScheduledLesson>(`/office/lessons/${rescheduleId}`, {
            method: 'PUT',
            body: values,
          })
        : apiRequest<ScheduledLesson>('/office/lessons', {
            method: 'POST',
            body: values,
          })
    }
    await delay(100)

    const conflicts = detectSchedulingConflicts(
      {
        date: values.date,
        startTime: values.startTime,
        durationMinutes: values.durationMinutes,
        instructorId: values.instructorId,
        vehicleId: values.vehicleId,
        ignoreLessonId: rescheduleId,
      },
      lessonsStore,
      instructorsStore,
      vehiclesStore
    )

    if (conflicts.hasConflict) {
      throw new Error(
        conflicts.instructorConflict ||
          conflicts.vehicleConflict ||
          conflicts.availabilityConflict ||
          'Scheduling conflict detected'
      )
    }

    const learner = INITIAL_LEARNERS.find((l) => l.id === values.learnerId)
    const instructor = instructorsStore.find((i) => i.id === values.instructorId)
    const vehicle = vehiclesStore.find((v) => v.id === values.vehicleId)
    const course = ENROLLMENT_COURSES.find((c) => c.id === values.courseId)

    if (!instructor || !vehicle || !course) {
      throw new Error('Invalid instructor, vehicle, or course selection')
    }

    if (rescheduleId) {
      const existing = lessonsStore.find((l) => l.id === rescheduleId)
      if (!existing) throw new Error('Lesson not found')
      const updated: ScheduledLesson = {
        ...existing,
        learnerId: values.learnerId,
        learnerName: learner?.fullName ?? existing.learnerName,
        learnerPhone: learner?.phone ?? existing.learnerPhone,
        instructorId: instructor.id,
        instructorName: instructor.name,
        vehicleId: vehicle.id,
        vehicleRegistration: vehicle.registrationNumber,
        courseId: course.id,
        courseName: course.name,
        lessonType: values.lessonType,
        date: values.date,
        startTime: values.startTime,
        durationMinutes: values.durationMinutes,
        pickupLocation: values.pickupLocation,
        notes: values.notes || undefined,
        status: 'scheduled',
      }
      lessonsStore = lessonsStore.map((l) =>
        l.id === rescheduleId ? updated : l
      )
      return updated
    }

    const nextNum = 501 + lessonsStore.length
    const created: ScheduledLesson = {
      id: `SCH-${nextNum}`,
      learnerId: values.learnerId,
      learnerName: learner?.fullName ?? 'Learner',
      learnerPhone: learner?.phone ?? '',
      instructorId: instructor.id,
      instructorName: instructor.name,
      vehicleId: vehicle.id,
      vehicleRegistration: vehicle.registrationNumber,
      courseId: course.id,
      courseName: course.name,
      lessonType: values.lessonType,
      date: values.date,
      startTime: values.startTime,
      durationMinutes: values.durationMinutes,
      pickupLocation: values.pickupLocation,
      status: 'scheduled',
      notes: values.notes || undefined,
    }
    lessonsStore = [created, ...lessonsStore]
    return created
  },

  async updateLessonStatus(
    lessonId: string,
    status: ScheduledLessonStatus
  ): Promise<ScheduledLesson> {
    if (!USE_MOCKS) {
      return apiRequest<ScheduledLesson>(`/office/lessons/${lessonId}`, {
        method: 'PATCH',
        body: { status },
      })
    }
    await delay(80)
    const existing = lessonsStore.find((l) => l.id === lessonId)
    if (!existing) throw new Error('Lesson not found')
    const updated: ScheduledLesson = { ...existing, status }
    lessonsStore = lessonsStore.map((l) => (l.id === lessonId ? updated : l))
    return updated
  },
}


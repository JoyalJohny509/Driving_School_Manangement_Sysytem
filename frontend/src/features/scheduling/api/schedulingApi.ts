import { officeApi } from '@/features/office/api/officeApi'
import { INITIAL_LEARNERS } from '@/features/office/data/mockOfficeData'
import { ENROLLMENT_COURSES } from '@/features/office/enrollmentSchemas'
import { apiRequest, USE_MOCKS } from '@/lib/api/client'
import {
  mapBackendFine,
  mapBackendInstructor,
  mapBackendLesson,
  mapBackendVehicle,
  type BackendFine,
  type BackendInstructor,
  type BackendLesson,
  type BackendListResponse,
  type BackendVehicle,
} from '@/lib/api/liveMappers'
import {
  INITIAL_FLEET_VEHICLES,
  INITIAL_INSTRUCTORS,
  INITIAL_SCHEDULED_LESSONS,
  INITIAL_TRAFFIC_FINES,
} from '../data/mockSchedulingData'
import type { InstructorFormValues, LessonFormValues } from '../schemas'
import type {
  FleetVehicle,
  Instructor,
  InstructorStatus,
  ScheduleChangeNotification,
  ScheduledLesson,
  ScheduledLessonStatus,
  TrafficFine,
  VehicleStatus,
} from '../types'
import {
  detectSchedulingConflicts,
  EXTRA_LESSON_DEFAULT_PRICE,
  isLateCancellation,
} from '../utils/conflictDetection'

let instructorsStore: Instructor[] = [...INITIAL_INSTRUCTORS]
let vehiclesStore: FleetVehicle[] = [...INITIAL_FLEET_VEHICLES]
let lessonsStore: ScheduledLesson[] = [...INITIAL_SCHEDULED_LESSONS]
let finesStore: TrafficFine[] = [...INITIAL_TRAFFIC_FINES]
let scheduleNotificationsStore: ScheduleChangeNotification[] = []

const delay = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

function pushNotification(learnerId: string, learnerName: string, message: string) {
  scheduleNotificationsStore = [
    {
      id: `SCH-NTF-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      learnerId,
      learnerName,
      message,
      createdAt: new Date().toISOString(),
    },
    ...scheduleNotificationsStore,
  ]
}

export const schedulingApi = {
  async getInstructors(): Promise<Instructor[]> {
    if (!USE_MOCKS) {
      const res = await apiRequest<BackendListResponse<BackendInstructor>>('/instructors')
      return res.items.map(mapBackendInstructor)
    }
    await delay()
    return [...instructorsStore]
  },

  async saveInstructor(
    values: InstructorFormValues,
    editingId?: string
  ): Promise<Instructor> {
    if (!USE_MOCKS) {
      const payload = {
        full_name: values.name.trim(),
        phone: values.phone.replace(/\D/g, '').slice(-10),
        shift_start: values.availableFrom,
        shift_end: values.availableTo,
        is_available: values.status === 'active',
      }
      const row = editingId
        ? await apiRequest<BackendInstructor>(`/instructors/${editingId}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest<BackendInstructor>('/instructors', {
            method: 'POST',
            body: { ...payload, gender: 'male', hourly_rate: 350 },
          })
      return mapBackendInstructor(row)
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
      gender: 'male',
      phone: values.phone,
      email: values.email,
      specialization: values.specialization,
      assignedVehicleId,
      shift: 'morning',
      availableFrom: values.availableFrom,
      availableTo: values.availableTo,
      workingDays: [1, 2, 3, 4, 5, 6],
      hourlyRate: 340,
      isAbsent: false,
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
      const row = await apiRequest<BackendInstructor>(
        `/instructors/${instructorId}`,
        {
          method: 'PATCH',
          body: { is_active: status === 'active' },
        }
      )
      return mapBackendInstructor(row)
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

  async toggleInstructorAbsence(
    instructorId: string,
    isAbsent: boolean
  ): Promise<{ instructor: Instructor; affectedLessons: ScheduledLesson[] }> {
    if (!USE_MOCKS) {
      const row = await apiRequest<BackendInstructor>(
        `/instructors/${instructorId}`,
        {
          method: 'PATCH',
          body: { is_available: !isAbsent },
        }
      )
      return { instructor: mapBackendInstructor(row), affectedLessons: [] }
    }
    await delay(80)
    const existing = instructorsStore.find((i) => i.id === instructorId)
    if (!existing) throw new Error('Instructor not found')
    const updated: Instructor = { ...existing, isAbsent }
    instructorsStore = instructorsStore.map((i) =>
      i.id === instructorId ? updated : i
    )
    const affectedLessons = lessonsStore.filter(
      (l) => l.instructorId === instructorId && l.status === 'scheduled'
    )
    if (isAbsent) {
      for (const l of affectedLessons) {
        pushNotification(
          l.learnerId,
          l.learnerName,
          `Your ${l.date} ${l.startTime} lesson with ${existing.name} is being reassigned due to instructor absence.`
        )
      }
    }
    return { instructor: updated, affectedLessons }
  },

  async getVehicles(): Promise<FleetVehicle[]> {
    if (!USE_MOCKS) {
      const res = await apiRequest<BackendListResponse<BackendVehicle>>('/vehicles')
      return res.items.map(mapBackendVehicle)
    }
    await delay()
    return [...vehiclesStore]
  },

  async updateVehicle(
    vehicleId: string,
    patch: { status?: VehicleStatus; assignedInstructorId?: string | null }
  ): Promise<FleetVehicle> {
    if (!USE_MOCKS) {
      const row = await apiRequest<BackendVehicle>(`/vehicles/${vehicleId}`, {
        method: 'PATCH',
        body: {
          is_available:
            patch.status !== undefined
              ? patch.status !== 'under_maintenance'
              : undefined,
        },
      })
      return mapBackendVehicle(row)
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

  async reportVehicleBreakdown(
    vehicleId: string,
    reason: string,
    replacementVehicleId?: string
  ): Promise<{
    vehicle: FleetVehicle
    affectedLessons: ScheduledLesson[]
  }> {
    await delay(100)
    const existing = vehiclesStore.find((v) => v.id === vehicleId)
    if (!existing) throw new Error('Vehicle not found')

    const updatedVehicle: FleetVehicle = {
      ...existing,
      status: 'under_maintenance',
      breakdownCount: existing.breakdownCount + 1,
      maintenanceNotes: `Breakdown reported: ${reason}`,
    }
    vehiclesStore = vehiclesStore.map((v) =>
      v.id === vehicleId ? updatedVehicle : v
    )

    const affectedLessons = lessonsStore.filter(
      (l) => l.vehicleId === vehicleId && l.status === 'scheduled'
    )

    const replacement = replacementVehicleId
      ? vehiclesStore.find((v) => v.id === replacementVehicleId)
      : undefined

    for (const lesson of affectedLessons) {
      if (replacement) {
        lessonsStore = lessonsStore.map((l) =>
          l.id === lesson.id
            ? {
                ...l,
                vehicleId: replacement.id,
                vehicleRegistration: replacement.registrationNumber,
                notes: `${l.notes ? `${l.notes} | ` : ''}Vehicle swapped due to breakdown.`,
              }
            : l
        )
        pushNotification(
          lesson.learnerId,
          lesson.learnerName,
          `Vehicle ${existing.registrationNumber} had a breakdown. Your ${lesson.date} ${lesson.startTime} lesson has been reassigned to ${replacement.registrationNumber}.`
        )
      } else {
        pushNotification(
          lesson.learnerId,
          lesson.learnerName,
          `Vehicle ${existing.registrationNumber} is under maintenance; office will reschedule your ${lesson.date} ${lesson.startTime} lesson.`
        )
      }
    }

    return { vehicle: updatedVehicle, affectedLessons }
  },

  async getLessons(params?: {
    date?: string
    startDate?: string
    endDate?: string
    instructorId?: string
    vehicleId?: string
    status?: string
  }): Promise<ScheduledLesson[]> {
    if (!USE_MOCKS) {
      const qs = new URLSearchParams()
      if (params?.startDate) qs.set('start_date', params.startDate)
      if (params?.endDate) qs.set('end_date', params.endDate)
      if (params?.date && !params?.startDate && !params?.endDate) {
        qs.set('date', params.date)
      }
      if (params?.instructorId && params.instructorId !== 'all') {
        qs.set('instructor_id', params.instructorId)
      }
      if (params?.vehicleId && params.vehicleId !== 'all') {
        qs.set('vehicle_id', params.vehicleId)
      }
      if (params?.status && params.status !== 'all') {
        qs.set('status', params.status)
      }
      const query = qs.toString()
      const res = await apiRequest<BackendListResponse<BackendLesson>>(
        query ? `/lessons?${query}` : '/lessons'
      )
      return res.items.map(mapBackendLesson)
    }
    await delay()
    return [...lessonsStore]
  },

  async saveLesson(
    values: LessonFormValues,
    rescheduleId?: string
  ): Promise<ScheduledLesson> {
    if (!USE_MOCKS) {
      const startIso = `${values.date}T${values.startTime}:00+05:30`
      if (rescheduleId) {
        const row = await apiRequest<BackendLesson>(
          `/lessons/${rescheduleId}/reassign`,
          {
            method: 'POST',
            body: {
              instructor_id: values.instructorId,
              vehicle_id: values.vehicleId,
              start_time: startIso,
            },
          }
        )
        return mapBackendLesson(row)
      }
      const row = await apiRequest<BackendLesson>('/lessons', {
        method: 'POST',
        body: {
          learner_id: values.learnerId,
          instructor_id: values.instructorId,
          vehicle_id: values.vehicleId,
          vehicle_kind: values.lessonType === 'scooter' ? 'scooter' : 'car',
          start_time: startIso,
          home_pickup: Boolean(values.pickupLocation),
          is_extra_lesson: values.lessonType === 'extra',
        },
      })
      return mapBackendLesson(row)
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
      pushNotification(
        updated.learnerId,
        updated.learnerName,
        `Your lesson was rescheduled to ${updated.date} at ${updated.startTime} with ${updated.instructorName}.`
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
      extraLessonPrice:
        values.lessonType === 'extra' ? EXTRA_LESSON_DEFAULT_PRICE : undefined,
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
      const mappedStatus =
        status === 'in_progress' ? 'scheduled' : status
      const row = await apiRequest<BackendLesson>(`/lessons/${lessonId}/status`, {
        method: 'PATCH',
        body: { status: mappedStatus },
      })
      return mapBackendLesson(row)
    }
    await delay(80)
    const existing = lessonsStore.find((l) => l.id === lessonId)
    if (!existing) throw new Error('Lesson not found')

    let lateCancelled = existing.lateCancelled
    if (status === 'completed' && existing.status !== 'completed') {
      officeApi.incrementLearnerCompletedLessons(existing.learnerId, 1)
    } else if (status === 'cancelled' && existing.status !== 'cancelled') {
      if (isLateCancellation(existing.date, existing.startTime)) {
        lateCancelled = true
        // Late cancellation (< 3 hours) still counts against learner's course
        officeApi.incrementLearnerCompletedLessons(existing.learnerId, 1)
      }
      pushNotification(
        existing.learnerId,
        existing.learnerName,
        lateCancelled
          ? `Lesson on ${existing.date} (${existing.startTime}) was cancelled <3 hours before start and counted against your course.`
          : `Lesson on ${existing.date} (${existing.startTime}) was cancelled.`
      )
    }

    const updated: ScheduledLesson = { ...existing, status, lateCancelled }
    lessonsStore = lessonsStore.map((l) => (l.id === lessonId ? updated : l))
    return updated
  },

  async getTrafficFines(): Promise<TrafficFine[]> {
    if (!USE_MOCKS) {
      const res = await apiRequest<BackendListResponse<BackendFine>>('/fines')
      return res.items.map(mapBackendFine)
    }
    await delay(80)
    return [...finesStore]
  },

  async createTrafficFine(input: {
    vehicleId: string
    fineDate: string
    amount: number
    reason: string
  }): Promise<TrafficFine> {
    await delay(100)
    const vehicle = vehiclesStore.find((v) => v.id === input.vehicleId)
    if (!vehicle) throw new Error('Vehicle not found')

    // Identify responsible instructor from lesson on that date or assigned instructor
    const matchingLesson = lessonsStore.find(
      (l) =>
        l.vehicleId === vehicle.id &&
        l.date === input.fineDate &&
        l.status !== 'cancelled'
    )
    const assignedInstructor = instructorsStore.find(
      (i) => i.id === vehicle.assignedInstructorId
    )
    const instructorId =
      matchingLesson?.instructorId ?? assignedInstructor?.id ?? null
    const instructorName =
      matchingLesson?.instructorName ??
      assignedInstructor?.name ??
      'Unassigned / Pool'

    const created: TrafficFine = {
      id: `FINE-${201 + finesStore.length}`,
      vehicleId: vehicle.id,
      vehicleRegistration: vehicle.registrationNumber,
      instructorId,
      instructorName,
      fineDate: input.fineDate,
      amount: input.amount,
      reason: input.reason,
      status: 'unpaid',
    }
    finesStore = [created, ...finesStore]
    return created
  },

  async toggleFineStatus(fineId: string): Promise<TrafficFine> {
    await delay(80)
    const existing = finesStore.find((f) => f.id === fineId)
    if (!existing) throw new Error('Fine not found')
    const updated: TrafficFine = {
      ...existing,
      status: existing.status === 'paid' ? 'unpaid' : 'paid',
    }
    finesStore = finesStore.map((f) => (f.id === fineId ? updated : f))
    return updated
  },

  async getScheduleNotifications(
    learnerId?: string
  ): Promise<ScheduleChangeNotification[]> {
    await delay(50)
    return learnerId
      ? scheduleNotificationsStore.filter((n) => n.learnerId === learnerId)
      : [...scheduleNotificationsStore]
  },
}

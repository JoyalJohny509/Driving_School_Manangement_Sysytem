import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { schedulingApi } from '../api/schedulingApi'
import type { InstructorFormValues, LessonFormValues } from '../schemas'
import type {
  InstructorStatus,
  ScheduledLessonStatus,
  VehicleStatus,
} from '../types'

export const schedulingKeys = {
  all: ['scheduling'] as const,
  instructors: () => [...schedulingKeys.all, 'instructors'] as const,
  vehicles: () => [...schedulingKeys.all, 'vehicles'] as const,
  lessons: () => [...schedulingKeys.all, 'lessons'] as const,
}

export function useInstructors() {
  return useQuery({
    queryKey: schedulingKeys.instructors(),
    queryFn: () => schedulingApi.getInstructors(),
  })
}

export function useSaveInstructor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      values,
      editingId,
    }: {
      values: InstructorFormValues
      editingId?: string
    }) => schedulingApi.saveInstructor(values, editingId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: schedulingKeys.instructors(),
      })
    },
  })
}

export function useUpdateInstructorStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      instructorId,
      status,
    }: {
      instructorId: string
      status: InstructorStatus
    }) => schedulingApi.updateInstructorStatus(instructorId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: schedulingKeys.instructors(),
      })
    },
  })
}

export function useVehicles() {
  return useQuery({
    queryKey: schedulingKeys.vehicles(),
    queryFn: () => schedulingApi.getVehicles(),
  })
}

export function useUpdateVehicle() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      vehicleId,
      patch,
    }: {
      vehicleId: string
      patch: { status?: VehicleStatus; assignedInstructorId?: string | null }
    }) => schedulingApi.updateVehicle(vehicleId, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() })
      void queryClient.invalidateQueries({
        queryKey: schedulingKeys.instructors(),
      })
    },
  })
}

export function useScheduledLessons() {
  return useQuery({
    queryKey: schedulingKeys.lessons(),
    queryFn: () => schedulingApi.getLessons(),
  })
}

export function useSaveLesson() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      values,
      rescheduleId,
    }: {
      values: LessonFormValues
      rescheduleId?: string
    }) => schedulingApi.saveLesson(values, rescheduleId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: schedulingKeys.lessons() })
    },
  })
}

export function useUpdateLessonStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      lessonId,
      status,
    }: {
      lessonId: string
      status: ScheduledLessonStatus
    }) => schedulingApi.updateLessonStatus(lessonId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: schedulingKeys.lessons() })
    },
  })
}


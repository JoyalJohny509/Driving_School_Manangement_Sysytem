import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { learnerKeys } from '@/features/learner/hooks/useLearnerQueries'
import { officeKeys } from '@/features/office/hooks/useOfficeQueries'
import { schedulingApi } from '../api/schedulingApi'
import type { InstructorFormValues, LessonFormValues } from '../schemas'
import type {
  InstructorStatus,
  ScheduledLessonStatus,
  VehicleStatus,
} from '../types'

export interface LessonQueryParams {
  date?: string
  startDate?: string
  endDate?: string
  instructorId?: string
  vehicleId?: string
  status?: string
}

export const schedulingKeys = {
  all: ['scheduling'] as const,
  instructors: () => [...schedulingKeys.all, 'instructors'] as const,
  vehicles: () => [...schedulingKeys.all, 'vehicles'] as const,
  lessons: (params?: LessonQueryParams) =>
    params
      ? ([...schedulingKeys.all, 'lessons', params] as const)
      : ([...schedulingKeys.all, 'lessons'] as const),
  fines: () => [...schedulingKeys.all, 'fines'] as const,
  notifications: (learnerId?: string) =>
    [...schedulingKeys.all, 'notifications', learnerId ?? 'all'] as const,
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

export function useToggleInstructorAbsence() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      instructorId,
      isAbsent,
    }: {
      instructorId: string
      isAbsent: boolean
    }) => schedulingApi.toggleInstructorAbsence(instructorId, isAbsent),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: schedulingKeys.instructors(),
      })
      void queryClient.invalidateQueries({
        queryKey: schedulingKeys.notifications(),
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

export function useReportVehicleBreakdown() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      vehicleId,
      reason,
      replacementVehicleId,
    }: {
      vehicleId: string
      reason: string
      replacementVehicleId?: string
    }) =>
      schedulingApi.reportVehicleBreakdown(
        vehicleId,
        reason,
        replacementVehicleId
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() })
      void queryClient.invalidateQueries({ queryKey: schedulingKeys.lessons() })
      void queryClient.invalidateQueries({
        queryKey: schedulingKeys.notifications(),
      })
    },
  })
}

export function useScheduledLessons(params?: LessonQueryParams) {
  return useQuery({
    queryKey: schedulingKeys.lessons(params),
    queryFn: () => schedulingApi.getLessons(params),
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
      void queryClient.invalidateQueries({ queryKey: learnerKeys.dashboard() })
      void queryClient.invalidateQueries({
        queryKey: schedulingKeys.notifications(),
      })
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
      void queryClient.invalidateQueries({ queryKey: officeKeys.learners() })
      void queryClient.invalidateQueries({ queryKey: learnerKeys.dashboard() })
      void queryClient.invalidateQueries({
        queryKey: schedulingKeys.notifications(),
      })
    },
  })
}

export function useTrafficFines() {
  return useQuery({
    queryKey: schedulingKeys.fines(),
    queryFn: () => schedulingApi.getTrafficFines(),
  })
}

export function useCreateTrafficFine() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      vehicleId: string
      fineDate: string
      amount: number
      reason: string
    }) => schedulingApi.createTrafficFine(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: schedulingKeys.fines() })
    },
  })
}

export function useToggleFineStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (fineId: string) => schedulingApi.toggleFineStatus(fineId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: schedulingKeys.fines() })
    },
  })
}

export function useScheduleNotifications(learnerId?: string) {
  return useQuery({
    queryKey: schedulingKeys.notifications(learnerId),
    queryFn: () => schedulingApi.getScheduleNotifications(learnerId),
  })
}

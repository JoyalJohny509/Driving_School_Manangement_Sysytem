import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { officeKeys } from '@/features/office/hooks/useOfficeQueries'
import { learnerApi } from '../api/learnerApi'
import type { LearnerProfileUpdateValues } from '../schemas'

export const learnerKeys = {
  all: ['learner-portal'] as const,
  dashboard: () => [...learnerKeys.all, 'dashboard'] as const,
  questions: () => [...learnerKeys.all, 'questions'] as const,
  attempts: () => [...learnerKeys.all, 'attempts'] as const,
}

export function useLearnerDashboard() {
  return useQuery({
    queryKey: learnerKeys.dashboard(),
    queryFn: () => learnerApi.getDashboardData(),
  })
}

export function usePracticeQuestions() {
  return useQuery({
    queryKey: learnerKeys.questions(),
    queryFn: () => learnerApi.getPracticeQuestions(),
  })
}

export function useTestAttempts() {
  return useQuery({
    queryKey: learnerKeys.attempts(),
    queryFn: () => learnerApi.getTestAttempts(),
  })
}

export function useSubmitPracticeTest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      answers: Record<string, number>
      passingPercent: number
      durationSecondsUsed: number
    }) => learnerApi.submitPracticeTest(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: learnerKeys.attempts() })
      void queryClient.invalidateQueries({ queryKey: learnerKeys.dashboard() })
    },
  })
}

export function useUpdateLearnerProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: LearnerProfileUpdateValues) =>
      learnerApi.updatePermittedProfile(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: learnerKeys.dashboard() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.learners() })
    },
  })
}


import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRole } from '@/context/RoleContext'
import { officeKeys } from '@/features/office/hooks/useOfficeQueries'
import { learnerApi } from '../api/learnerApi'
import type { LearnerProfileUpdateValues } from '../schemas'

export const learnerKeys = {
  all: ['learner-portal'] as const,
  dashboard: (userId?: string) =>
    userId ? ([...learnerKeys.all, 'dashboard', userId] as const) : ([...learnerKeys.all, 'dashboard'] as const),
  questions: (userId?: string) =>
    userId ? ([...learnerKeys.all, 'questions', userId] as const) : ([...learnerKeys.all, 'questions'] as const),
  attempts: (userId?: string) =>
    userId ? ([...learnerKeys.all, 'attempts', userId] as const) : ([...learnerKeys.all, 'attempts'] as const),
}

export function useLearnerDashboard() {
  const { user, isAuthenticated } = useRole()
  const userId = user?.id ?? ''
  return useQuery({
    queryKey: learnerKeys.dashboard(userId),
    queryFn: () => learnerApi.getDashboardData(),
    enabled: isAuthenticated && Boolean(userId),
  })
}

export function usePracticeQuestions() {
  const { user, isAuthenticated } = useRole()
  const userId = user?.id ?? ''
  return useQuery({
    queryKey: learnerKeys.questions(userId),
    queryFn: () => learnerApi.getPracticeQuestions(),
    enabled: isAuthenticated && Boolean(userId),
  })
}

export function useTestAttempts() {
  const { user, isAuthenticated } = useRole()
  const userId = user?.id ?? ''
  return useQuery({
    queryKey: learnerKeys.attempts(userId),
    queryFn: () => learnerApi.getTestAttempts(userId),
    enabled: isAuthenticated && Boolean(userId),
  })
}

export function useSubmitPracticeTest() {
  const queryClient = useQueryClient()
  const { user } = useRole()
  const userId = user?.id ?? ''
  return useMutation({
    mutationFn: (payload: {
      answers: Record<string, number>
      passingPercent: number
      durationSecondsUsed: number
    }) =>
      learnerApi.submitPracticeTest({
        learnerId: userId,
        ...payload,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: learnerKeys.attempts(userId) })
      void queryClient.invalidateQueries({ queryKey: learnerKeys.dashboard(userId) })
    },
  })
}

export function useUpdateLearnerProfile() {
  const queryClient = useQueryClient()
  const { user } = useRole()
  const userId = user?.id ?? ''
  return useMutation({
    mutationFn: (values: LearnerProfileUpdateValues) =>
      learnerApi.updatePermittedProfile(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: learnerKeys.dashboard(userId) })
      void queryClient.invalidateQueries({ queryKey: officeKeys.learners() })
    },
  })
}

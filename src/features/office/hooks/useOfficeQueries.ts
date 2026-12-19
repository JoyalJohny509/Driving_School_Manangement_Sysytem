import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { officeApi } from '../api/officeApi'
import type { EnquiryFormValues, LearnerFormValues } from '../schemas'
import type { EnquiryStatus } from '../types'

export const officeKeys = {
  all: ['office'] as const,
  dashboard: () => [...officeKeys.all, 'dashboard'] as const,
  enquiries: () => [...officeKeys.all, 'enquiries'] as const,
  learners: () => [...officeKeys.all, 'learners'] as const,
  learnerDetail: (id: string) => [...officeKeys.learners(), id] as const,
}

export function useOfficeDashboard() {
  return useQuery({
    queryKey: officeKeys.dashboard(),
    queryFn: () => officeApi.getDashboardSummary(),
  })
}

export function useEnquiries() {
  return useQuery({
    queryKey: officeKeys.enquiries(),
    queryFn: () => officeApi.getEnquiries(),
  })
}

export function useCreateEnquiry() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: EnquiryFormValues) => officeApi.createEnquiry(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: officeKeys.enquiries() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.dashboard() })
    },
  })
}

export function useUpdateEnquiryStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      enquiryId,
      status,
    }: {
      enquiryId: string
      status: EnquiryStatus
    }) => officeApi.updateEnquiryStatus(enquiryId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: officeKeys.enquiries() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.dashboard() })
    },
  })
}

export function useLearners() {
  return useQuery({
    queryKey: officeKeys.learners(),
    queryFn: () => officeApi.getLearners(),
  })
}

export function useLearnerDetail(learnerId: string) {
  return useQuery({
    queryKey: officeKeys.learnerDetail(learnerId),
    queryFn: () => officeApi.getLearnerById(learnerId),
    enabled: Boolean(learnerId),
  })
}

export function useCreateLearner() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      values,
      sourceEnquiryId,
    }: {
      values: LearnerFormValues
      sourceEnquiryId?: string
    }) => officeApi.createLearner(values, sourceEnquiryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: officeKeys.learners() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.enquiries() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.dashboard() })
    },
  })
}


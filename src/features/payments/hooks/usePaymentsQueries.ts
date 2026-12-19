import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { officeKeys } from '@/features/office/hooks/useOfficeQueries'
import { paymentsApi } from '../api/paymentsApi'
import type { PaymentRecordFormValues } from '../schemas'

export const paymentKeys = {
  all: ['payments'] as const,
  list: () => [...paymentKeys.all, 'list'] as const,
  summaries: () => [...paymentKeys.all, 'summaries'] as const,
}

export function usePayments() {
  return useQuery({
    queryKey: paymentKeys.list(),
    queryFn: () => paymentsApi.getPayments(),
  })
}

export function useLearnerFeeSummaries() {
  return useQuery({
    queryKey: paymentKeys.summaries(),
    queryFn: () => paymentsApi.getLearnerFeeSummaries(),
  })
}

export function useRecordPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: PaymentRecordFormValues) =>
      paymentsApi.recordPayment(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.list() })
      void queryClient.invalidateQueries({ queryKey: paymentKeys.summaries() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.enrollments() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.dashboard() })
    },
  })
}


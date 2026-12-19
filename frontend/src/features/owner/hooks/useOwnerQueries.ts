import { useQuery } from '@tanstack/react-query'
import { ownerApi } from '../api/ownerApi'

export const ownerKeys = {
  all: ['owner'] as const,
  analytics: () => [...ownerKeys.all, 'analytics'] as const,
}

export function useOwnerAnalytics() {
  return useQuery({
    queryKey: ownerKeys.analytics(),
    queryFn: () => ownerApi.getAnalyticsSummary(),
  })
}


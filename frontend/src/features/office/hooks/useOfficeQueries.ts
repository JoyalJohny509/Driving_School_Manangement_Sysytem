import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { officeApi } from '../api/officeApi'
import type { EnrollmentFormValues } from '../enrollmentSchemas'
import type { EnrollmentDocument, EnrollmentStatus } from '../enrollmentTypes'
import type { LicenceUpdateValues, RtoBookingValues } from '../licenceSchemas'
import type { RtoTestStatus } from '../licenceTypes'
import type { EnquiryFormValues, LearnerFormValues } from '../schemas'
import type { EnquiryStatus } from '../types'

export const officeKeys = {
  all: ['office'] as const,
  dashboard: () => [...officeKeys.all, 'dashboard'] as const,
  enquiries: () => [...officeKeys.all, 'enquiries'] as const,
  learners: () => [...officeKeys.all, 'learners'] as const,
  learnerDetail: (id: string) => [...officeKeys.learners(), id] as const,
  courses: () => [...officeKeys.all, 'courses'] as const,
  enrollments: () => [...officeKeys.all, 'enrollments'] as const,
  licences: () => [...officeKeys.all, 'licences'] as const,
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

export function useCourses() {
  return useQuery({
    queryKey: officeKeys.courses(),
    queryFn: () => officeApi.getCourses(),
  })
}

export function useEnrollments() {
  return useQuery({
    queryKey: officeKeys.enrollments(),
    queryFn: () => officeApi.getEnrollments(),
  })
}

export function useCreateEnrollment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      values,
      documents,
    }: {
      values: EnrollmentFormValues
      documents: EnrollmentDocument[]
    }) => officeApi.createEnrollment(values, documents),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: officeKeys.enrollments() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.learners() })
      void queryClient.invalidateQueries({ queryKey: officeKeys.dashboard() })
    },
  })
}

export function useUpdateEnrollmentStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      enrollmentId,
      status,
    }: {
      enrollmentId: string
      status: EnrollmentStatus
    }) => officeApi.updateEnrollmentStatus(enrollmentId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: officeKeys.enrollments() })
    },
  })
}

export function useLicences() {
  return useQuery({
    queryKey: officeKeys.licences(),
    queryFn: () => officeApi.getLicences(),
  })
}

export function useUpdateLicenceRecord() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      licenceId,
      values,
      documentMeta,
    }: {
      licenceId: string
      values: LicenceUpdateValues
      documentMeta?: { fileName: string; fileSize: number } | null
    }) => officeApi.updateLicenceRecord(licenceId, values, documentMeta),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: officeKeys.licences() })
    },
  })
}

export function useBookRtoTest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      licenceId,
      values,
    }: {
      licenceId: string
      values: RtoBookingValues
    }) => officeApi.bookRtoTest(licenceId, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: officeKeys.licences() })
    },
  })
}

export function useUpdateRtoTestStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      licenceId,
      testId,
      status,
    }: {
      licenceId: string
      testId: string
      status: RtoTestStatus
    }) => officeApi.updateRtoTestStatus(licenceId, testId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: officeKeys.licences() })
    },
  })
}

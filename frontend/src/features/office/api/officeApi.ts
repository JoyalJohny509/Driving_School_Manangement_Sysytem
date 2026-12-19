import { apiClient, USE_MOCK_API } from '@/lib/api/client'
import { INITIAL_ENROLLMENTS } from '../data/mockEnrollmentsData'
import { INITIAL_LICENCES } from '../data/mockLicencesData'
import {
  FLEET_SUMMARY,
  INITIAL_ENQUIRIES,
  INITIAL_LEARNERS,
  INITIAL_LESSONS,
} from '../data/mockOfficeData'
import {
  ENROLLMENT_COURSES,
  REGISTRATION_FEE,
  type EnrollmentFormValues,
} from '../enrollmentSchemas'
import type {
  Enrollment,
  EnrollmentDocument,
  EnrollmentStatus,
} from '../enrollmentTypes'
import type { LicenceUpdateValues, RtoBookingValues } from '../licenceSchemas'
import type { LicenceRecord, RtoTestRecord, RtoTestStatus } from '../licenceTypes'
import type { EnquiryFormValues, LearnerFormValues } from '../schemas'
import type {
  Enquiry,
  EnquiryStatus,
  Learner,
  LearnerLesson,
  OfficeDashboardSummary,
} from '../types'
import { addSixMonths } from '../utils/licenceEligibility'

// Session-persistent mock store (replaced when FastAPI endpoints are connected)
let enquiriesStore: Enquiry[] = [...INITIAL_ENQUIRIES]
let learnersStore: Learner[] = [...INITIAL_LEARNERS]
let enrollmentsStore: Enrollment[] = [...INITIAL_ENROLLMENTS]
let licencesStore: LicenceRecord[] = [...INITIAL_LICENCES]
const lessonsStore: LearnerLesson[] = [...INITIAL_LESSONS]

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms))

export const officeApi = {
  async getDashboardSummary(): Promise<OfficeDashboardSummary> {
    if (!USE_MOCK_API) {
      // Coordinate with FastAPI backend contract when available
      return apiClient.get<OfficeDashboardSummary>('/office/dashboard')
    }
    await delay()

    const activeLearners = learnersStore.filter(
      (l) => l.status === 'active'
    ).length
    const newEnquiries = enquiriesStore.filter(
      (e) => e.status === 'new'
    ).length
    const todaysLessons = lessonsStore.filter(
      (l) => l.date === '2026-12-19' && l.status === 'scheduled'
    )
    const pendingLearners = learnersStore.filter((l) => l.pendingAmount > 0)
    const pendingPaymentsAmount = pendingLearners.reduce(
      (sum, l) => sum + l.pendingAmount,
      0
    )

    return {
      totalLearners: learnersStore.length,
      activeLearners,
      newEnquiries,
      todaysScheduledLessons: todaysLessons.length,
      pendingPaymentsAmount,
      pendingPaymentsCount: pendingLearners.length,
      availableVehicles: FLEET_SUMMARY.availableVehicles,
      totalVehicles: FLEET_SUMMARY.totalVehicles,
      recentEnquiries: enquiriesStore.slice(0, 5),
      upcomingLessons: todaysLessons,
    }
  },

  async getEnquiries(): Promise<Enquiry[]> {
    if (!USE_MOCK_API) {
      return apiClient.get<Enquiry[]>('/office/enquiries')
    }
    await delay()
    return [...enquiriesStore]
  },

  async createEnquiry(values: EnquiryFormValues): Promise<Enquiry> {
    if (!USE_MOCK_API) {
      return apiClient.post<Enquiry>('/office/enquiries', values)
    }
    await delay()
    const nextNumber = 1043 + enquiriesStore.length
    const created: Enquiry = {
      id: `ENQ-${nextNumber}`,
      learnerName: values.learnerName,
      age: values.age,
      phone: values.phone,
      email: values.email,
      preferredVehicle: values.preferredVehicle,
      licenceStatus: values.licenceStatus,
      preferredPickupLocation: values.preferredPickupLocation,
      preferredPickupTime: values.preferredPickupTime,
      courseInterest: values.courseInterest,
      source: values.source,
      status: values.status,
      needsWomanInstructor: values.needsWomanInstructor,
      trialLessonRequested: values.trialLessonRequested,
      notes: values.notes || undefined,
      createdAt: new Date().toISOString(),
    }
    enquiriesStore = [created, ...enquiriesStore]
    return created
  },

  async updateEnquiryStatus(
    enquiryId: string,
    status: EnquiryStatus
  ): Promise<Enquiry> {
    if (!USE_MOCK_API) {
      return apiClient.patch<Enquiry>(`/office/enquiries/${enquiryId}`, {
        status,
      })
    }
    await delay(80)
    const idx = enquiriesStore.findIndex((e) => e.id === enquiryId)
    if (idx === -1) {
      throw new Error(`Enquiry ${enquiryId} not found`)
    }
    const updated: Enquiry = { ...enquiriesStore[idx], status }
    enquiriesStore = enquiriesStore.map((e) =>
      e.id === enquiryId ? updated : e
    )
    return updated
  },

  async getLearners(): Promise<Learner[]> {
    if (!USE_MOCK_API) {
      return apiClient.get<Learner[]>('/office/learners')
    }
    await delay()
    return [...learnersStore]
  },

  async getLearnerById(
    learnerId: string
  ): Promise<{ learner: Learner; lessons: LearnerLesson[] }> {
    if (!USE_MOCK_API) {
      return apiClient.get<{ learner: Learner; lessons: LearnerLesson[] }>(
        `/office/learners/${learnerId}`
      )
    }
    await delay()
    const learner = learnersStore.find((l) => l.id === learnerId)
    if (!learner) {
      throw new Error(`Learner ${learnerId} not found`)
    }
    const lessons = lessonsStore.filter((l) => l.learnerId === learnerId)
    return { learner, lessons }
  },

  updateLearnerProfile(
    learnerId: string,
    patch: {
      phone: string
      email: string
      address: string
      emergencyContact: string
    }
  ): Learner {
    const existing = learnersStore.find((l) => l.id === learnerId)
    if (!existing) {
      throw new Error(`Learner ${learnerId} not found`)
    }
    const updated: Learner = { ...existing, ...patch }
    learnersStore = learnersStore.map((l) =>
      l.id === learnerId ? updated : l
    )
    return updated
  },

  incrementLearnerCompletedLessons(learnerId: string, delta = 1): Learner | null {
    const existing = learnersStore.find((l) => l.id === learnerId)
    if (!existing) return null
    const nextCompleted = Math.min(
      existing.totalLessons,
      Math.max(0, existing.completedLessons + delta)
    )
    const updated: Learner = { ...existing, completedLessons: nextCompleted }
    learnersStore = learnersStore.map((l) =>
      l.id === learnerId ? updated : l
    )
    return updated
  },

  async createLearner(
    values: LearnerFormValues,
    sourceEnquiryId?: string
  ): Promise<Learner> {
    if (!USE_MOCK_API) {
      return apiClient.post<Learner>('/office/learners', {
        ...values,
        source_enquiry_id: sourceEnquiryId,
      })
    }
    await delay()
    const nextNum = 2001 + learnersStore.length
    const created: Learner = {
      id: `LRN-${nextNum}`,
      fullName: values.fullName,
      age: values.age,
      phone: values.phone,
      email: values.email,
      dateOfBirth: values.dateOfBirth,
      address: values.address,
      emergencyContact: values.emergencyContact,
      vehiclePreference: values.vehiclePreference,
      needsWomanInstructor: values.needsWomanInstructor,
      licenceStatus: values.licenceStatus,
      licenceNumber: values.licenceNumber || undefined,
      licenceExpiry: values.licenceExpiry || undefined,
      enrolledCourse: values.enrolledCourse,
      totalLessons: values.totalLessons,
      completedLessons: 0,
      pendingAmount: values.pendingAmount,
      status: values.status,
      joinedAt: new Date().toISOString().slice(0, 10),
      sourceEnquiryId,
      skills: [
        { skill: 'Steering & Control', score: 0 },
        { skill: 'Mirror & Blind Spot', score: 0 },
        { skill: 'Parking & Reversing', score: 0 },
        { skill: 'Traffic & Signals', score: 0 },
      ],
    }

    learnersStore = [created, ...learnersStore]

    if (sourceEnquiryId) {
      enquiriesStore = enquiriesStore.map((enq) =>
        enq.id === sourceEnquiryId
          ? {
              ...enq,
              status: 'converted',
              convertedLearnerId: created.id,
            }
          : enq
      )
    }

    return created
  },

  async getEnrollments(): Promise<Enrollment[]> {
    if (!USE_MOCK_API) {
      // Coordinate with FastAPI backend contract when available
      return apiClient.get<Enrollment[]>('/office/enrollments')
    }
    await delay()
    return [...enrollmentsStore]
  },

  async createEnrollment(
    values: EnrollmentFormValues,
    documents: EnrollmentDocument[]
  ): Promise<Enrollment> {
    if (!USE_MOCK_API) {
      return apiClient.post<Enrollment>('/office/enrollments', {
        ...values,
        documents,
      })
    }
    await delay()

    const learner = learnersStore.find((l) => l.id === values.learnerId)
    if (!learner) {
      throw new Error('Selected learner not found')
    }
    const course = ENROLLMENT_COURSES.find((c) => c.id === values.courseId)
    if (!course) {
      throw new Error('Selected course not found')
    }

    const totalFee = Math.max(
      0,
      course.price + REGISTRATION_FEE - values.discount
    )
    const balance = Math.max(0, totalFee - values.paidAmount)
    const nextNum = 3001 + enrollmentsStore.length

    const created: Enrollment = {
      id: `ENR-${nextNum}`,
      learnerId: learner.id,
      learnerName: learner.fullName,
      learnerPhone: learner.phone,
      courseId: course.id,
      courseName: course.name,
      vehicleType: course.vehicleType,
      includedLessons: course.includedLessons,
      pickupLocation: values.pickupLocation,
      preferredTime: values.preferredTime,
      enrollmentDate: new Date().toISOString().slice(0, 10),
      baseFee: course.price,
      registrationFee: REGISTRATION_FEE,
      discount: values.discount,
      totalFee,
      paidAmount: values.paidAmount,
      balance,
      paymentMode: values.paymentMode,
      documents,
      signatureDataUrl: values.signatureDataUrl,
      signedAt: values.signatureDataUrl ? new Date().toISOString() : undefined,
      status: values.status,
    }

    enrollmentsStore = [created, ...enrollmentsStore]
    return created
  },

  async updateEnrollmentStatus(
    enrollmentId: string,
    status: EnrollmentStatus
  ): Promise<Enrollment> {
    if (!USE_MOCK_API) {
      return apiClient.patch<Enrollment>(`/office/enrollments/${enrollmentId}`, {
        status,
      })
    }
    await delay(80)
    const existing = enrollmentsStore.find((e) => e.id === enrollmentId)
    if (!existing) {
      throw new Error(`Enrollment ${enrollmentId} not found`)
    }
    const updated: Enrollment = { ...existing, status }
    enrollmentsStore = enrollmentsStore.map((e) =>
      e.id === enrollmentId ? updated : e
    )
    return updated
  },

  applyEnrollmentPayment(enrollmentId: string, amount: number): Enrollment {
    const existing = enrollmentsStore.find((e) => e.id === enrollmentId)
    if (!existing) {
      throw new Error(`Enrollment ${enrollmentId} not found`)
    }
    const nextPaid = existing.paidAmount + amount
    const nextBalance = Math.max(0, existing.totalFee - nextPaid)
    const nextStatus: EnrollmentStatus =
      nextBalance === 0 && existing.status === 'pending_payment'
        ? 'active'
        : existing.status

    const updated: Enrollment = {
      ...existing,
      paidAmount: nextPaid,
      balance: nextBalance,
      status: nextStatus,
    }
    enrollmentsStore = enrollmentsStore.map((e) =>
      e.id === enrollmentId ? updated : e
    )
    return updated
  },

  async getLicences(): Promise<LicenceRecord[]> {
    if (!USE_MOCK_API) {
      // Coordinate with FastAPI backend contract when available
      return apiClient.get<LicenceRecord[]>('/office/licences')
    }
    await delay()
    return [...licencesStore]
  },

  async updateLicenceRecord(
    licenceId: string,
    values: LicenceUpdateValues,
    documentMeta?: { fileName: string; fileSize: number } | null
  ): Promise<LicenceRecord> {
    if (!USE_MOCK_API) {
      return apiClient.patch<LicenceRecord>(`/office/licences/${licenceId}`, {
        ...values,
        documentMeta,
      })
    }
    await delay(100)
    const existing = licencesStore.find((l) => l.id === licenceId)
    if (!existing) {
      throw new Error(`Licence record ${licenceId} not found`)
    }
    const expiryDate = values.issueDate ? addSixMonths(values.issueDate) : ''
    const updated: LicenceRecord = {
      ...existing,
      licenceNumber: values.licenceNumber,
      issueDate: values.issueDate,
      expiryDate: existing.isPermanent ? existing.expiryDate : expiryDate,
      documentVerification: values.documentVerification,
      documentName:
        documentMeta === null
          ? undefined
          : documentMeta?.fileName ?? existing.documentName,
      documentSize:
        documentMeta === null
          ? undefined
          : documentMeta?.fileSize ?? existing.documentSize,
    }
    licencesStore = licencesStore.map((l) =>
      l.id === licenceId ? updated : l
    )
    return updated
  },

  async bookRtoTest(
    licenceId: string,
    values: RtoBookingValues
  ): Promise<RtoTestRecord> {
    if (!USE_MOCK_API) {
      return apiClient.post<RtoTestRecord>(
        `/office/licences/${licenceId}/rto-tests`,
        values
      )
    }
    await delay(100)
    const existing = licencesStore.find((l) => l.id === licenceId)
    if (!existing) {
      throw new Error(`Licence record ${licenceId} not found`)
    }
    const created: RtoTestRecord = {
      id: `RTO-${905 + existing.rtoTests.length + licencesStore.length}`,
      learnerId: existing.learnerId,
      testDate: values.testDate,
      timeSlot: values.timeSlot,
      rtoLocation: values.rtoLocation,
      bookingReference: values.bookingReference,
      attemptNumber: existing.rtoTests.length + 1,
      status: 'pending',
      remarks: values.remarks || undefined,
    }
    licencesStore = licencesStore.map((l) =>
      l.id === licenceId ? { ...l, rtoTests: [created, ...l.rtoTests] } : l
    )
    return created
  },

  async updateRtoTestStatus(
    licenceId: string,
    testId: string,
    status: RtoTestStatus
  ): Promise<LicenceRecord> {
    if (!USE_MOCK_API) {
      return apiClient.patch<LicenceRecord>(
        `/office/licences/${licenceId}/rto-tests/${testId}`,
        { status }
      )
    }
    await delay(80)
    const existing = licencesStore.find((l) => l.id === licenceId)
    if (!existing) {
      throw new Error(`Licence record ${licenceId} not found`)
    }
    const updated: LicenceRecord = {
      ...existing,
      rtoTests: existing.rtoTests.map((t) =>
        t.id === testId ? { ...t, status } : t
      ),
    }
    licencesStore = licencesStore.map((l) =>
      l.id === licenceId ? updated : l
    )
    return updated
  },
}


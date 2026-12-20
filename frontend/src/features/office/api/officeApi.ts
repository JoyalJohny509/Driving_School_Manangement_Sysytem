import { apiRequest, USE_MOCKS } from '@/lib/api/client'
import {
  mapBackendEnrollment,
  mapBackendLearner,
  mapBackendLicence,
  mapLeadToEnquiry,
  type BackendEnrollment,
  type BackendLead,
  type BackendLearner,
  type BackendLicenceTracking,
  type BackendListResponse,
} from '@/lib/api/liveMappers'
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
  CourseCatalogItem,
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
    if (!USE_MOCKS) {
      const dash = await apiRequest<{
        people: { total_learners: number; active_enrollments: number; total_leads: number }
        lessons_today: { total: number; upcoming: number; completed: number }
        fleet: { total_vehicles: number; available_vehicles: number }
        billing: { pending_amount: number; pending_count: number }
      }>('/dashboard')
      return {
        totalLearners: dash.people.total_learners,
        activeLearners: dash.people.active_enrollments,
        newEnquiries: dash.people.total_leads,
        todaysScheduledLessons: dash.lessons_today.upcoming,
        pendingPaymentsAmount: dash.billing.pending_amount,
        pendingPaymentsCount: dash.billing.pending_count,
        availableVehicles: dash.fleet.available_vehicles,
        totalVehicles: dash.fleet.total_vehicles,
        recentEnquiries: [],
        upcomingLessons: [],
      }
    }
    await delay()

    const activeLearners = learnersStore.filter(
      (l) => l.status === 'active'
    ).length
    const newEnquiries = enquiriesStore.filter(
      (e) => e.status === 'new'
    ).length
    const todaysLessons = lessonsStore.filter(
      (l) => l.date === new Date().toISOString().split('T')[0] && l.status === 'scheduled'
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
    if (!USE_MOCKS) {
      const res = await apiRequest<BackendListResponse<BackendLead>>('/leads?limit=100')
      return res.items.map(mapLeadToEnquiry)
    }
    await delay()
    return [...enquiriesStore]
  },

  async createEnquiry(values: EnquiryFormValues): Promise<Enquiry> {
    if (!USE_MOCKS) {
      const digits = values.phone.replace(/\D/g, '')
      const phone10 = digits.length >= 10 ? digits.slice(-10) : digits
      const source =
        values.source === 'walk-in'
          ? 'walk_in'
          : values.source === 'phone'
            ? 'call'
            : 'whatsapp'
      const created = await apiRequest<BackendLead>('/leads', {
        method: 'POST',
        body: {
          full_name: values.learnerName.trim(),
          phone: phone10,
          source,
          vehicle_wanted:
            values.preferredVehicle === 'two-wheeler' ? 'scooter' : 'car',
          has_ll: values.licenceStatus === 'learners_permit',
          pickup_address: values.preferredPickupLocation.trim() || null,
          notes: values.notes?.trim() || null,
        },
      })
      return mapLeadToEnquiry(created)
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
    if (!USE_MOCKS) {
      const stage =
        status === 'contacted'
          ? 'contacted'
          : status === 'trial'
            ? 'trial_booked'
            : status === 'converted'
              ? 'converted'
              : status === 'lost'
                ? 'lost'
                : 'new'
      const updated = await apiRequest<BackendLead>(`/leads/${enquiryId}`, {
        method: 'PATCH',
        body: { stage },
      })
      return mapLeadToEnquiry(updated)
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
    if (!USE_MOCKS) {
      const res = await apiRequest<BackendListResponse<BackendLearner>>('/learners?limit=500')
      return res.items.map(mapBackendLearner)
    }
    await delay()
    return [...learnersStore]
  },

  async getLearnerById(
    learnerId: string
  ): Promise<{ learner: Learner; lessons: LearnerLesson[] }> {
    if (!USE_MOCKS) {
      const res = await apiRequest<{
        learner: BackendLearner
        lessons: Array<{
          id: string
          learner_id: string
          status: string
          start_time?: string | null
          end_time?: string | null
          home_pickup?: boolean
          vehicle_kind?: string
          instructor_name?: string | null
          vehicle_reg?: string | null
          rating?: number | null
          note_text?: string | null
          created_at?: string
        }>
      }>(`/learners/${encodeURIComponent(learnerId)}/timeline`)
      return {
        learner: mapBackendLearner(res.learner),
        lessons: (res.lessons ?? []).map((l) => {
          const st = l.start_time ? new Date(l.start_time) : null
          const en = l.end_time ? new Date(l.end_time) : null
          const dateStr = st
            ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(st)
            : l.created_at
              ? l.created_at.slice(0, 10)
              : ''
          const timeSlot =
            st && en
              ? `${new Intl.DateTimeFormat('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                }).format(st)} - ${new Intl.DateTimeFormat('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                }).format(en)}`
              : l.vehicle_kind ?? 'car'
          return {
            id: l.id,
            learnerId: l.learner_id,
            learnerName: res.learner.full_name,
            date: dateStr,
            timeSlot,
            instructorName: l.instructor_name || 'Assigned Instructor',
            vehiclePlate: l.vehicle_reg || '',
            pickupLocation: l.home_pickup ? 'Home Pickup' : 'Main Centre',
            status: (l.status === 'completed' || l.status === 'cancelled' || l.status === 'scheduled'
              ? l.status
              : 'scheduled') as LearnerLesson['status'],
            rating: l.rating ?? undefined,
            notes: l.note_text ?? undefined,
          }
        }),
      }
    }
    await delay()
    const learner = learnersStore.find((l) => l.id === learnerId)
    if (!learner) {
      throw new Error(`Learner ${learnerId} not found`)
    }
    const lessons = lessonsStore.filter((l) => l.learnerId === learnerId)
    return { learner, lessons }
  },

  updateLearnerSkills(
    learnerId: string,
    skillRatings: Record<string, number>
  ): Learner | null {
    const existing = learnersStore.find((l) => l.id === learnerId)
    if (!existing) return null

    const nextSkills = existing.skills.map((item) => {
      const lower = item.skill.toLowerCase()
      const matched = Object.entries(skillRatings).find(([key]) =>
        lower.includes(key.toLowerCase().split(' ')[0])
      )
      return matched ? { ...item, score: matched[1] } : item
    })

    // Add Hill Start explicitly if missing and submitted by instructor
    if (
      skillRatings['Hill Start'] !== undefined &&
      !nextSkills.some((s) => s.skill.toLowerCase().includes('hill'))
    ) {
      nextSkills.push({
        skill: 'Hill Start',
        score: skillRatings['Hill Start'],
      })
    }

    const updated: Learner = { ...existing, skills: nextSkills }
    learnersStore = learnersStore.map((l) =>
      l.id === learnerId ? updated : l
    )
    return updated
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
    if (!USE_MOCKS) {
      if (sourceEnquiryId) {
        const coursesRes = await apiRequest<
          BackendListResponse<{ id: string; vehicle_kind: 'car' | 'scooter' }>
        >('/courses')
        const targetKind =
          values.vehiclePreference === 'two-wheeler' ? 'scooter' : 'car'
        const matchedCourse =
          coursesRes.items.find((c) => c.vehicle_kind === targetKind) ??
          coursesRes.items[0]
        if (!matchedCourse) {
          throw new Error('No active course found to convert this lead.')
        }
        const converted = await apiRequest<{ learner: BackendLearner }>(
          `/leads/${sourceEnquiryId}/convert`,
          {
            method: 'POST',
            body: {
              course_id: matchedCourse.id,
              dob: values.dateOfBirth || null,
              gender: values.needsWomanInstructor ? 'female' : null,
            },
          }
        )
        return mapBackendLearner(converted.learner)
      }
      throw new Error(
        'Direct learner creation is not yet exposed by FastAPI. Create a lead first and use Convert to Learner.'
      )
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

  async getCourses(): Promise<CourseCatalogItem[]> {
    if (!USE_MOCKS) {
      const res = await apiRequest<
        BackendListResponse<{
          id: string
          name: string
          vehicle_kind: string | null
          total_lessons: number
          fee_amount: number
          rto_fee_amount: number
          extra_lesson_fee: number
          is_active: boolean
        }>
      >('/courses')
      return res.items.map((c) => ({
        id: c.id,
        name: c.name,
        vehicleType: c.vehicle_kind === 'scooter' ? 'two-wheeler' : 'car',
        price: Number(c.fee_amount),
        includedLessons: Number(c.total_lessons),
        description: `${c.total_lessons} lessons${c.rto_fee_amount > 0 ? ` + \u20b9${Number(c.rto_fee_amount).toLocaleString('en-IN')} RTO fee` : ''}`,
      }))
    }
    await delay()
    return [...ENROLLMENT_COURSES]
  },

  async getEnrollments(): Promise<Enrollment[]> {
    if (!USE_MOCKS) {
      const res = await apiRequest<BackendListResponse<BackendEnrollment>>(
        '/enrollments?limit=500'
      )
      return res.items.map(mapBackendEnrollment)
    }
    await delay()
    return [...enrollmentsStore]
  },

  async createEnrollment(
    values: EnrollmentFormValues,
    documents: EnrollmentDocument[]
  ): Promise<Enrollment> {
    if (!USE_MOCKS) {
      const created = await apiRequest<BackendEnrollment>('/enrollments', {
        method: 'POST',
        body: {
          learner_id: values.learnerId,
          course_id: values.courseId,
          pickup_location: values.pickupLocation,
          preferred_time: values.preferredTime,
          discount: values.discount,
          paid_amount: values.paidAmount,
          payment_mode: values.paymentMode,
          status: values.status,
          signature_data_url: values.signatureDataUrl,
        },
      })
      return mapBackendEnrollment(created)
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
    if (!USE_MOCKS) {
      const updated = await apiRequest<BackendEnrollment>(
        `/enrollments/${enrollmentId}`,
        {
          method: 'PATCH',
          body: { status },
        }
      )
      return mapBackendEnrollment(updated)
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
    if (!USE_MOCKS) {
      const res = await apiRequest<BackendListResponse<BackendLicenceTracking>>(
        '/licence-tracking'
      )
      return res.items.map(mapBackendLicence)
    }
    await delay()
    return [...licencesStore]
  },

  async updateLicenceRecord(
    licenceId: string,
    values: LicenceUpdateValues,
    documentMeta?: { fileName: string; fileSize: number } | null
  ): Promise<LicenceRecord> {
    if (!USE_MOCKS) {
      return apiRequest<LicenceRecord>(`/office/licences/${licenceId}`, {
        method: 'PATCH',
        body: {
          ...values,
          documentMeta,
        },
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
    if (!USE_MOCKS) {
      return apiRequest<RtoTestRecord>(
        `/office/licences/${licenceId}/rto-tests`,
        {
          method: 'POST',
          body: values,
        }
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
    if (!USE_MOCKS) {
      return apiRequest<LicenceRecord>(
        `/office/licences/${licenceId}/rto-tests/${testId}`,
        {
          method: 'PATCH',
          body: { status },
        }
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


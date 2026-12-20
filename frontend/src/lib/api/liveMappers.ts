import type { Enrollment, EnrollmentStatus } from '@/features/office/enrollmentTypes'
import type { LicenceRecord } from '@/features/office/licenceTypes'
import type { Enquiry, EnquirySource, EnquiryStatus, Learner } from '@/features/office/types'
import type { PaymentTransaction } from '@/features/payments/types'
import type {
  FleetVehicle,
  Instructor,
  ScheduledLesson,
  ScheduledLessonStatus,
  TrafficFine,
} from '@/features/scheduling/types'

export interface BackendListResponse<T> {
  items: T[]
  count?: number
  total?: number
}

export interface BackendLead {
  id: string
  full_name: string
  phone: string
  source: string
  vehicle_wanted: 'car' | 'scooter'
  has_ll: boolean
  pickup_address: string | null
  stage: string
  follow_up_at: string | null
  notes: string | null
  converted_learner_id: string | null
  created_at: string
}

export function mapLeadToEnquiry(row: BackendLead): Enquiry {
  const source: EnquirySource =
    row.source === 'walk_in' || row.source === 'walk-in'
      ? 'walk-in'
      : row.source === 'whatsapp'
        ? 'whatsapp'
        : 'phone'
  const status: EnquiryStatus =
    row.stage === 'contacted'
      ? 'contacted'
      : row.stage === 'trial_booked'
        ? 'trial'
        : row.stage === 'converted'
          ? 'converted'
          : row.stage === 'lost'
            ? 'lost'
            : 'new'

  return {
    id: row.id,
    learnerName: row.full_name,
    age: 0,
    phone: row.phone,
    email: '',
    preferredVehicle: row.vehicle_wanted === 'scooter' ? 'two-wheeler' : 'car',
    licenceStatus: row.has_ll ? 'learners_permit' : 'none',
    preferredPickupLocation: row.pickup_address || 'Main Centre',
    preferredPickupTime: row.follow_up_at
      ? new Date(row.follow_up_at).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      : '09:00',
    courseInterest:
      row.vehicle_wanted === 'scooter' ? 'Two-Wheeler (10 × 30m)' : 'Car Learner (20 × 45m)',
    source,
    status,
    hasLL: row.has_ll,
    trialRequested: row.stage === 'trial_booked',
    needsWomanInstructor: false,
    trialLessonRequested: row.stage === 'trial_booked',
    notes: row.notes || undefined,
    createdAt: row.created_at,
    convertedLearnerId: row.converted_learner_id || undefined,
  }
}

export interface BackendLearner {
  id: string
  full_name: string
  phone: string
  address: string | null
  dob: string | null
  gender: string | null
  docs_complete: boolean
  guardian_phone?: string | null
  progress_code?: string | null
  created_at: string
}

function calcAge(dob: string | null): number {
  if (!dob) return 0
  const birth = new Date(dob)
  if (Number.isNaN(birth.getTime())) return 0
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  const m = now.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1
  return Math.max(0, age)
}

export function mapBackendLearner(row: BackendLearner): Learner {
  return {
    id: row.id,
    fullName: row.full_name,
    age: calcAge(row.dob),
    phone: row.phone,
    email: '',
    dateOfBirth: row.dob || '',
    address: row.address || '',
    emergencyContact: row.guardian_phone || '',
    guardianPhone: row.guardian_phone || undefined,
    progressCode: row.progress_code || null,
    vehiclePreference: 'car',
    needsWomanInstructor: row.gender === 'female',
    licenceStatus: 'none',
    enrolledCourse: 'Live Enrollment',
    totalLessons: 0,
    completedLessons: 0,
    pendingAmount: 0,
    status: 'active',
    joinedAt: row.created_at,
    skills: [],
  }
}

export interface BackendInstructor {
  id: string
  user_id: string | null
  full_name: string
  phone: string
  gender: string | null
  shift_start: string
  shift_end: string
  hourly_rate: number
  is_available: boolean
  is_active?: boolean
}

export function mapBackendInstructor(row: BackendInstructor): Instructor {
  const start = row.shift_start.slice(0, 5)
  const end = row.shift_end.slice(0, 5)
  const startHour = Number(start.split(':')[0] || 6)
  return {
    id: row.id,
    name: row.full_name,
    gender: row.gender === 'female' ? 'female' : 'male',
    phone: row.phone,
    email: '',
    specialization: 'both',
    assignedVehicleId: null,
    shift: startHour < 12 ? 'morning' : 'evening',
    availableFrom: start,
    availableTo: end,
    workingDays: [1, 2, 3, 4, 5, 6],
    hourlyRate: row.hourly_rate,
    isAbsent: !row.is_available,
    status: row.is_active === false ? 'inactive' : 'active',
  }
}

export interface BackendVehicle {
  id: string
  reg_number: string
  model: string
  vehicle_kind: 'car' | 'scooter'
  is_available: boolean
  breakdown_count: number
  fuel_total?: number
  repair_total?: number
  last_service_date?: string | null
  insurance_expiry?: string | null
  puc_expiry?: string | null
  fitness_expiry?: string | null
  next_expiry_date?: string | null
  recent_instructor_name?: string | null
}

export function mapBackendVehicle(row: BackendVehicle): FleetVehicle {
  return {
    id: row.id,
    registrationNumber: row.reg_number,
    model: row.model,
    vehicleType: row.vehicle_kind,
    transmission: row.vehicle_kind === 'scooter' ? 'gearless' : 'manual',
    status: row.is_available ? 'available' : 'under_maintenance',
    assignedInstructorId: null,
    recentInstructorName: row.recent_instructor_name ?? null,
    lastServiceDate: row.last_service_date ?? '',
    nextServiceDue: row.next_expiry_date ?? '',
    insuranceExpiry: row.insurance_expiry ?? '',
    permitExpiry: row.fitness_expiry ?? '',
    pucExpiry: row.puc_expiry ?? '',
    fitnessExpiry: row.fitness_expiry ?? '',
    fuelExpenses: Number(row.fuel_total ?? 0),
    repairExpenses: Number(row.repair_total ?? 0),
    breakdownCount: row.breakdown_count,
  }
}

export interface BackendLesson {
  id: string
  enrollment_id: string | null
  learner_id: string
  learner_name?: string | null
  instructor_id: string
  instructor_name?: string | null
  vehicle_id: string
  vehicle_reg?: string | null
  vehicle_model?: string | null
  vehicle_kind: 'car' | 'scooter'
  start_time: string
  end_time: string
  status: string
  home_pickup: boolean
  is_extra_lesson: boolean
  created_at: string
}

export function mapBackendLesson(row: BackendLesson): ScheduledLesson {
  const start = new Date(row.start_time)
  const end = new Date(row.end_time)
  const durationMinutes = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / 60000)
  )
  const datePart = row.start_time.slice(0, 10)
  const timePart = row.start_time.slice(11, 16)
  const status: ScheduledLessonStatus =
    row.status === 'completed'
      ? 'completed'
      : row.status === 'cancelled' || row.status === 'late_cancelled'
        ? 'cancelled'
        : 'scheduled'

  return {
    id: row.id,
    learnerId: row.learner_id,
    learnerName: row.learner_name || 'Learner',
    learnerPhone: '',
    instructorId: row.instructor_id,
    instructorName: row.instructor_name || 'Instructor',
    vehicleId: row.vehicle_id,
    vehicleRegistration: row.vehicle_reg || 'Vehicle',
    vehicleModel: row.vehicle_model || undefined,
    courseId: row.enrollment_id || '',
    courseName: row.vehicle_kind === 'scooter' ? 'Scooter Course' : 'Car Course',
    lessonType: row.is_extra_lesson ? 'extra' : row.vehicle_kind,
    date: datePart,
    startTime: timePart,
    durationMinutes,
    pickupLocation: row.home_pickup ? 'Home Pickup' : 'Main Centre',
    homePickup: Boolean(row.home_pickup),
    status,
    rawStatus:
      row.status === 'reassigned' ||
      row.status === 'completed' ||
      row.status === 'cancelled' ||
      row.status === 'late_cancelled'
        ? row.status
        : 'scheduled',
    lateCancelled: row.status === 'late_cancelled',
  }
}

export interface BackendFine {
  id: string
  vehicle_id: string
  reg_number?: string | null
  fine_time: string
  amount: number
  reason: string
  matched_lesson_id: string | null
  created_at: string
}

export function mapBackendFine(row: BackendFine): TrafficFine {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    vehicleRegistration: row.reg_number || 'Vehicle',
    instructorId: null,
    instructorName: row.matched_lesson_id ? 'Matched Lesson' : 'Unmatched',
    fineDate: row.fine_time.slice(0, 10),
    amount: row.amount,
    reason: row.reason,
    status: 'unpaid',
  }
}

export interface BackendLicenceTracking {
  id: string
  learner_id: string
  learner_name?: string | null
  stage: string
  ll_number: string | null
  ll_issued_date: string | null
  earliest_test_date: string | null
  ll_expiry_date: string | null
  test_date: string | null
  test_vehicle_id: string | null
  attempt_count: number
  updated_at: string
}

export function mapBackendLicence(row: BackendLicenceTracking): LicenceRecord {
  return {
    id: row.id,
    learnerId: row.learner_id,
    learnerName: row.learner_name || 'Learner',
    learnerPhone: '',
    vehiclePreference: 'car',
    licenceNumber: row.ll_number || '',
    issueDate: row.ll_issued_date || '',
    expiryDate: row.ll_expiry_date || '',
    isPermanent: row.stage === 'passed',
    documentVerification: row.ll_number ? 'verified' : 'pending',
    rtoTests: row.test_date
      ? [
          {
            id: `${row.id}-test`,
            learnerId: row.learner_id,
            testDate: row.test_date,
            timeSlot: '09:00',
            rtoLocation: 'RTO Test Track',
            bookingReference: row.ll_number || row.id.slice(0, 8).toUpperCase(),
            attemptNumber: Math.max(1, row.attempt_count || 1),
            status:
              row.stage === 'passed'
                ? 'passed'
                : row.stage === 'failed'
                  ? 'failed'
                  : 'pending',
          },
        ]
      : [],
  }
}

export interface BackendPayment {
  id: string
  enrollment_id: string | null
  learner_id: string
  learner_name?: string | null
  amount: number
  category: string
  mode: string
  reference_no: string | null
  status: string
  paid_at: string
}

export function mapBackendPayment(row: BackendPayment): PaymentTransaction {
  const mode =
    row.mode === 'upi' || row.mode === 'card' || row.mode === 'cash'
      ? row.mode
      : 'cash'
  const status =
    row.status === 'paid'
      ? 'completed'
      : row.status === 'pending'
        ? 'partial'
        : 'refunded'

  return {
    id: row.id,
    invoiceNumber: row.reference_no || row.id.slice(0, 8).toUpperCase(),
    enrollmentId: row.enrollment_id || '',
    learnerId: row.learner_id,
    learnerName: row.learner_name || 'Learner',
    learnerPhone: '',
    courseName: row.category.replace('_', ' '),
    category:
      row.category === 'extra_lesson' ||
      row.category === 'licence_service' ||
      row.category === 'course_fee'
        ? row.category
        : 'refresher_lesson',
    schoolFeeAmount: row.amount,
    govtFeeAmount: 0,
    amount: row.amount,
    paymentDate: row.paid_at.slice(0, 10),
    paymentMode: mode,
    transactionRef: row.reference_no || row.id.slice(0, 8).toUpperCase(),
    status,
    installmentNumber: 1,
    gstRatePercent: 18,
    taxableAmount: row.amount,
    cgstAmount: 0,
    sgstAmount: 0,
  }
}

export interface BackendEnrollment {
  id: string
  learner_id: string
  learner_name: string
  learner_phone: string
  pickup_address: string
  course_id: string
  course_name: string
  vehicle_kind: 'car' | 'scooter'
  fee_amount: number
  rto_fee_amount: number
  total_lessons: number
  lessons_remaining: number
  paid_amount: number
  status: string
  enrolled_at: string
}

export function mapBackendEnrollment(row: BackendEnrollment): Enrollment {
  const totalFee = row.fee_amount + row.rto_fee_amount
  const status: EnrollmentStatus =
    row.status === 'completed' ||
    row.status === 'cancelled' ||
    row.status === 'draft' ||
    row.status === 'pending_documents' ||
    row.status === 'pending_payment'
      ? row.status
      : 'active'

  return {
    id: row.id,
    learnerId: row.learner_id,
    learnerName: row.learner_name,
    learnerPhone: row.learner_phone,
    courseId: row.course_id,
    courseName: row.course_name,
    vehicleType: row.vehicle_kind === 'scooter' ? 'two-wheeler' : 'car',
    includedLessons: row.total_lessons,
    pickupLocation: row.pickup_address || 'Main Centre',
    preferredTime: '09:00',
    enrollmentDate: row.enrolled_at.slice(0, 10),
    baseFee: row.fee_amount,
    registrationFee: row.rto_fee_amount,
    discount: 0,
    totalFee,
    paidAmount: row.paid_amount,
    balance: Math.max(0, totalFee - row.paid_amount),
    paymentMode: 'upi',
    documents: [],
    signatureDataUrl: null,
    status,
  }
}

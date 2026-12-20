export type VehiclePreference = 'car' | 'two-wheeler'

export type EnquiryLicenceStatus =
  | 'none'
  | 'applied'
  | 'learners_permit'
  | 'expired'

export type LearnerLicenceStatus =
  | 'none'
  | 'applied'
  | 'learners_permit'
  | 'permanent'

export type EnquirySource = 'walk-in' | 'phone' | 'whatsapp'

export type EnquiryStatus = 'new' | 'contacted' | 'trial' | 'converted' | 'lost'

export type LearnerStatus = 'active' | 'completed' | 'paused'

export interface Enquiry {
  id: string
  learnerName: string
  age: number
  phone: string
  email: string
  preferredVehicle: VehiclePreference
  licenceStatus: EnquiryLicenceStatus
  preferredPickupLocation: string
  preferredPickupTime: string
  courseInterest: string
  source: EnquirySource
  status: EnquiryStatus
  hasLL?: boolean
  trialRequested?: boolean
  needsWomanInstructor: boolean
  trialLessonRequested: boolean
  notes?: string
  createdAt: string
  convertedLearnerId?: string
}

export interface LearnerSkillScore {
  skill: string
  score: number // out of 5
}

export interface Learner {
  id: string
  fullName: string
  age: number
  phone: string
  email: string
  dateOfBirth: string
  address: string
  emergencyContact: string
  guardianPhone?: string
  progressCode?: string | null
  vehiclePreference: VehiclePreference
  needsWomanInstructor: boolean
  licenceStatus: LearnerLicenceStatus
  licenceNumber?: string
  licenceExpiry?: string
  enrolledCourse: string
  totalLessons: number
  completedLessons: number
  pendingAmount: number
  status: LearnerStatus
  joinedAt: string
  sourceEnquiryId?: string
  skills: LearnerSkillScore[]
}

export interface LearnerLesson {
  id: string
  learnerId: string
  learnerName: string
  date: string
  timeSlot: string
  instructorName: string
  vehiclePlate: string
  pickupLocation: string
  status: 'scheduled' | 'completed' | 'cancelled'
  rating?: number
  notes?: string
}

export interface OfficeDashboardSummary {
  totalLearners: number
  activeLearners: number
  newEnquiries: number
  todaysScheduledLessons: number
  pendingPaymentsAmount: number
  pendingPaymentsCount: number
  availableVehicles: number
  totalVehicles: number
  recentEnquiries: Enquiry[]
  upcomingLessons: LearnerLesson[]
}


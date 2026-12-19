export type LicenceDocVerificationStatus = 'pending' | 'verified' | 'rejected'

export type RtoTestStatus = 'pending' | 'passed' | 'failed'

export type ComputedLicenceState =
  | 'pending_issue'
  | 'waiting_30_days'
  | 'eligible'
  | 'expired'
  | 'permanent'

export interface RtoTestRecord {
  id: string
  learnerId: string
  testDate: string
  timeSlot: string
  rtoLocation: string
  bookingReference: string
  attemptNumber: number
  status: RtoTestStatus
  remarks?: string
}

export interface LicenceRecord {
  id: string
  learnerId: string
  learnerName: string
  learnerPhone: string
  vehiclePreference: 'car' | 'two-wheeler'
  licenceNumber: string
  issueDate: string // YYYY-MM-DD, empty if pending
  expiryDate: string // YYYY-MM-DD, 6 months from issueDate
  isPermanent?: boolean
  documentName?: string
  documentSize?: number
  documentVerification: LicenceDocVerificationStatus
  rtoTests: RtoTestRecord[]
}

export interface LicenceEligibilityInfo {
  state: ComputedLicenceState
  isValid: boolean
  isExpired: boolean
  isExpiringSoon: boolean
  isEligibleForTest: boolean
  daysSinceIssue: number | null
  remainingWaitingDays: number
  daysUntilExpiry: number | null
}


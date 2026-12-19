import type { VehiclePreference } from './types'

export type EnrollmentStatus =
  | 'draft'
  | 'pending_documents'
  | 'pending_payment'
  | 'active'
  | 'completed'
  | 'cancelled'

export type DocumentType = 'id_proof' | 'address_proof' | 'learner_photo'

export type DocumentStatus = 'uploaded' | 'verified' | 'missing'

export type PaymentMode = 'cash' | 'upi' | 'card' | 'bank_transfer'

export interface CourseCatalogItem {
  id: string
  name: string
  vehicleType: VehiclePreference
  price: number
  includedLessons: number
  description: string
}

export interface EnrollmentDocument {
  id: string
  type: DocumentType
  label: string
  fileName: string
  fileSize: number
  mimeType: string
  status: DocumentStatus
  uploadedAt: string
}

export interface Enrollment {
  id: string
  learnerId: string
  learnerName: string
  learnerPhone: string
  courseId: string
  courseName: string
  vehicleType: VehiclePreference
  includedLessons: number
  pickupLocation: string
  preferredTime: string
  enrollmentDate: string
  baseFee: number
  registrationFee: number
  discount: number
  totalFee: number
  paidAmount: number
  balance: number
  paymentMode: PaymentMode
  documents: EnrollmentDocument[]
  signatureDataUrl: string | null
  signedAt?: string
  status: EnrollmentStatus
}


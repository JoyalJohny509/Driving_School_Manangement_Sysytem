import type { PaymentMode } from '@/features/office/enrollmentTypes'

export type PaymentRecordStatus = 'completed' | 'partial' | 'refunded'

export type PaymentCategory =
  | 'course_fee'
  | 'extra_lesson'
  | 'refresher_lesson'
  | 'licence_service'

export interface GstSchoolConfig {
  schoolName: string
  schoolAddress: string
  schoolPhone: string
  gstin: string
  sacCode: string
  defaultGstRatePercent: number
  isDemoConfig: boolean
}

export interface PaymentTransaction {
  id: string
  invoiceNumber: string
  enrollmentId: string
  learnerId: string
  learnerName: string
  learnerPhone: string
  courseName: string
  category: PaymentCategory
  schoolFeeAmount: number
  govtFeeAmount: number
  amount: number
  paymentMode: PaymentMode
  paymentDate: string // YYYY-MM-DD
  transactionRef: string
  remarks?: string
  status: PaymentRecordStatus
  installmentNumber: number
  gstRatePercent: number
  taxableAmount: number
  cgstAmount: number
  sgstAmount: number
}

export interface LearnerFeeSummary {
  enrollmentId: string
  learnerId: string
  learnerName: string
  learnerPhone: string
  courseName: string
  totalFee: number
  paidAmount: number
  remainingBalance: number
  installmentCount: number
  paymentStatus: 'paid' | 'partial' | 'unpaid'
}


import { officeApi } from '@/features/office/api/officeApi'
import { apiRequest, USE_MOCKS } from '@/lib/api/client'
import {
  mapBackendPayment,
  type BackendListResponse,
  type BackendPayment,
} from '@/lib/api/liveMappers'
import {
  calculateGstBreakdown,
  DEMO_GST_CONFIG,
} from '../config/gstConfig'
import { INITIAL_PAYMENTS } from '../data/mockPaymentsData'
import type { PaymentRecordFormValues } from '../schemas'
import type { LearnerFeeSummary, PaymentTransaction } from '../types'

let paymentsStore: PaymentTransaction[] = [...INITIAL_PAYMENTS]

const delay = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

export const paymentsApi = {
  async getPayments(): Promise<PaymentTransaction[]> {
    if (!USE_MOCKS) {
      const res = await apiRequest<BackendListResponse<BackendPayment>>('/payments')
      return res.items.map(mapBackendPayment)
    }
    await delay()
    return [...paymentsStore]
  },

  async getLearnerFeeSummaries(): Promise<LearnerFeeSummary[]> {
    if (!USE_MOCKS) {
      const [enrollments, payRes] = await Promise.all([
        officeApi.getEnrollments(),
        apiRequest<BackendListResponse<BackendPayment>>('/payments'),
      ])
      const countByEnrollment = new Map<string, number>()
      for (const row of payRes.items) {
        if (!row.enrollment_id) continue
        countByEnrollment.set(
          row.enrollment_id,
          (countByEnrollment.get(row.enrollment_id) ?? 0) + 1
        )
      }
      return enrollments.map((enr) => {
        const paymentStatus =
          enr.balance <= 0
            ? 'paid'
            : enr.paidAmount > 0
              ? 'partial'
              : 'unpaid'
        return {
          enrollmentId: enr.id,
          learnerId: enr.learnerId,
          learnerName: enr.learnerName,
          learnerPhone: enr.learnerPhone,
          courseName: enr.courseName,
          totalFee: enr.totalFee,
          paidAmount: enr.paidAmount,
          remainingBalance: enr.balance,
          installmentCount: countByEnrollment.get(enr.id) ?? 0,
          paymentStatus,
        }
      })
    }
    const enrollments = await officeApi.getEnrollments()
    return enrollments.map((enr) => {
      const installments = paymentsStore.filter(
        (p) => p.enrollmentId === enr.id
      )
      const paymentStatus =
        enr.balance <= 0
          ? 'paid'
          : enr.paidAmount > 0
            ? 'partial'
            : 'unpaid'

      return {
        enrollmentId: enr.id,
        learnerId: enr.learnerId,
        learnerName: enr.learnerName,
        learnerPhone: enr.learnerPhone,
        courseName: enr.courseName,
        totalFee: enr.totalFee,
        paidAmount: enr.paidAmount,
        remainingBalance: enr.balance,
        installmentCount: installments.length,
        paymentStatus,
      }
    })
  },

  async recordPayment(
    values: PaymentRecordFormValues
  ): Promise<PaymentTransaction> {
    if (!USE_MOCKS) {
      const enrollments = await officeApi.getEnrollments()
      const enr = enrollments.find((e) => e.id === values.enrollmentId)
      if (!enr) {
        throw new Error('Selected enrollment not found')
      }
      const row = await apiRequest<BackendPayment>('/payments', {
        method: 'POST',
        body: {
          learner_id: enr.learnerId,
          enrollment_id: enr.id,
          amount: Number(values.amount),
          category:
            values.category === 'refresher_lesson'
              ? 'refresher'
              : values.category,
          mode:
            values.paymentMode === 'bank_transfer'
              ? 'upi'
              : values.paymentMode,
          reference_no: values.transactionRef || null,
          status: 'paid',
        },
      })
      return mapBackendPayment(row)
    }
    await delay(100)

    const enrollments = await officeApi.getEnrollments()
    const enrollment = enrollments.find((e) => e.id === values.enrollmentId)
    if (!enrollment) {
      throw new Error('Selected enrollment not found')
    }
    if (values.amount > enrollment.balance) {
      throw new Error(
        `Payment amount (₹${values.amount.toLocaleString('en-IN')}) exceeds remaining balance (₹${enrollment.balance.toLocaleString('en-IN')})`
      )
    }

    const updatedEnrollment = officeApi.applyEnrollmentPayment(
      enrollment.id,
      values.amount
    )

    const existingInstallments = paymentsStore.filter(
      (p) => p.enrollmentId === enrollment.id
    ).length
    const rate = DEMO_GST_CONFIG.defaultGstRatePercent
    const gst = calculateGstBreakdown(values.amount, rate)
    const nextNum = 7001 + paymentsStore.length
    const invSeq = 101 + paymentsStore.length
    const totalAmount = values.amount + values.govtFeeAmount

    const created: PaymentTransaction = {
      id: `PAY-${nextNum}`,
      invoiceNumber: `INV-2026-0${invSeq}`,
      enrollmentId: enrollment.id,
      learnerId: enrollment.learnerId,
      learnerName: enrollment.learnerName,
      learnerPhone: enrollment.learnerPhone,
      courseName: enrollment.courseName,
      category: values.category,
      schoolFeeAmount: values.amount,
      govtFeeAmount: values.govtFeeAmount,
      amount: totalAmount,
      paymentMode: values.paymentMode,
      paymentDate: values.paymentDate,
      transactionRef: values.transactionRef,
      remarks: values.remarks || undefined,
      status: updatedEnrollment.balance === 0 ? 'completed' : 'partial',
      installmentNumber: existingInstallments + 1,
      gstRatePercent: rate,
      taxableAmount: gst.taxableAmount,
      cgstAmount: gst.cgstAmount,
      sgstAmount: gst.sgstAmount,
    }

    paymentsStore = [created, ...paymentsStore]
    return created
  },
}


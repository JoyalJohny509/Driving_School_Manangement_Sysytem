import {
  calculateGstBreakdown,
  DEMO_GST_CONFIG,
} from '../config/gstConfig'
import type { PaymentTransaction } from '../types'

const rate = DEMO_GST_CONFIG.defaultGstRatePercent

function makeTx(
  partial: Omit<
    PaymentTransaction,
    'gstRatePercent' | 'taxableAmount' | 'cgstAmount' | 'sgstAmount'
  >
): PaymentTransaction {
  const gst = calculateGstBreakdown(partial.amount, rate)
  return {
    ...partial,
    gstRatePercent: rate,
    taxableAmount: gst.taxableAmount,
    cgstAmount: gst.cgstAmount,
    sgstAmount: gst.sgstAmount,
  }
}

export const INITIAL_PAYMENTS: PaymentTransaction[] = [
  makeTx({
    id: 'PAY-7001',
    invoiceNumber: 'INV-2026-0101',
    enrollmentId: 'ENR-3002',
    learnerId: 'LRN-2002',
    learnerName: 'Neha Verma',
    learnerPhone: '+91 98451 66789',
    courseName: 'Fast-Track Car (10 Lessons)',
    amount: 5700,
    paymentMode: 'card',
    paymentDate: '2026-11-02',
    transactionRef: 'CARD-TXN-88120',
    remarks: 'Full course fee settled at enrollment.',
    status: 'completed',
    installmentNumber: 1,
  }),
  makeTx({
    id: 'PAY-7002',
    invoiceNumber: 'INV-2026-0102',
    enrollmentId: 'ENR-3001',
    learnerId: 'LRN-2001',
    learnerName: 'Aarav Mehta',
    learnerPhone: '+91 98860 11223',
    courseName: 'Comprehensive Car (20 Lessons)',
    amount: 4000,
    paymentMode: 'upi',
    paymentDate: '2026-11-18',
    transactionRef: 'UPI-431900218',
    remarks: '1st installment at admission.',
    status: 'partial',
    installmentNumber: 1,
  }),
  makeTx({
    id: 'PAY-7003',
    invoiceNumber: 'INV-2026-0103',
    enrollmentId: 'ENR-3001',
    learnerId: 'LRN-2001',
    learnerName: 'Aarav Mehta',
    learnerPhone: '+91 98860 11223',
    courseName: 'Comprehensive Car (20 Lessons)',
    amount: 2000,
    paymentMode: 'upi',
    paymentDate: '2026-12-04',
    transactionRef: 'UPI-432891004',
    remarks: '2nd installment before highway module.',
    status: 'partial',
    installmentNumber: 2,
  }),
  makeTx({
    id: 'PAY-7004',
    invoiceNumber: 'INV-2026-0104',
    enrollmentId: 'ENR-3004',
    learnerId: 'LRN-2004',
    learnerName: 'Meenakshi Iyer',
    learnerPhone: '+91 99802 55321',
    courseName: 'Two-Wheeler Gearless (8 Lessons)',
    amount: 2000,
    paymentMode: 'cash',
    paymentDate: '2026-12-05',
    transactionRef: 'RCPT-CASH-412',
    remarks: 'Initial deposit.',
    status: 'partial',
    installmentNumber: 1,
  }),
  makeTx({
    id: 'PAY-7005',
    invoiceNumber: 'INV-2026-0105',
    enrollmentId: 'ENR-3003',
    learnerId: 'LRN-2003',
    learnerName: 'Karthik Rao',
    learnerPhone: '+91 97412 88904',
    courseName: 'Comprehensive Car (20 Lessons)',
    amount: 3000,
    paymentMode: 'bank_transfer',
    paymentDate: '2026-12-17',
    transactionRef: 'NEFT-9901283',
    remarks: '1st installment via NEFT.',
    status: 'partial',
    installmentNumber: 1,
  }),
]


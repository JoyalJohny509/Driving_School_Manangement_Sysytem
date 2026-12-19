import type { GstSchoolConfig } from '../types'

/**
 * Configurable GST & School Invoice metadata.
 * Marked as demo configuration — replace with the school's registered GSTIN
 * and applicable statutory tax rate in production.
 */
export const DEMO_GST_CONFIG: GstSchoolConfig = {
  schoolName: 'DriveFlow Motor Training School (Demo)',
  schoolAddress: '100ft Road, Indiranagar, Bengaluru, Karnataka 560038',
  schoolPhone: '+91 80 4123 9000',
  gstin: 'DEMO-29XXXXX0000X1Z0',
  sacCode: '999293',
  defaultGstRatePercent: 18,
  isDemoConfig: true,
}

export function calculateGstBreakdown(
  grossAmount: number,
  gstRatePercent: number
): {
  taxableAmount: number
  cgstAmount: number
  sgstAmount: number
  totalGst: number
} {
  if (gstRatePercent <= 0) {
    return {
      taxableAmount: grossAmount,
      cgstAmount: 0,
      sgstAmount: 0,
      totalGst: 0,
    }
  }
  const taxableAmount = Number(
    (grossAmount / (1 + gstRatePercent / 100)).toFixed(2)
  )
  const totalGst = Number((grossAmount - taxableAmount).toFixed(2))
  const cgstAmount = Number((totalGst / 2).toFixed(2))
  const sgstAmount = Number((totalGst - cgstAmount).toFixed(2))
  return {
    taxableAmount,
    cgstAmount,
    sgstAmount,
    totalGst,
  }
}


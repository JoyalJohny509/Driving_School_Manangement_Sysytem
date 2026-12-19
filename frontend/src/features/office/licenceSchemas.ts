import { z } from 'zod'

export const RTO_LOCATIONS = [
  'RTO East — Indiranagar Track',
  'RTO Central — Koramangala Ground',
  'RTO South — Jayanagar Test Track',
  'RTO Electronic City — HSR Track',
] as const

export const licenceUpdateSchema = z
  .object({
    licenceNumber: z
      .string()
      .trim()
      .min(4, 'Licence number must be at least 4 characters')
      .or(z.literal('')),
    issueDate: z.string().trim(),
    documentVerification: z.enum(['pending', 'verified', 'rejected']),
  })
  .superRefine((data, ctx) => {
    if (data.issueDate && !data.licenceNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['licenceNumber'],
        message: 'Licence number is required when issue date is set',
      })
    }
    if (data.licenceNumber && !data.issueDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['issueDate'],
        message: 'Issue date is required to calculate eligibility and expiry',
      })
    }
  })

export type LicenceUpdateValues = z.infer<typeof licenceUpdateSchema>

export const rtoBookingSchema = z.object({
  testDate: z.string().trim().min(4, 'Please select an RTO test date'),
  timeSlot: z.string().trim().min(2, 'Please specify a time slot'),
  rtoLocation: z.string().trim().min(2, 'Please select an RTO location'),
  bookingReference: z
    .string()
    .trim()
    .min(4, 'Enter a valid RTO booking / slot reference'),
  remarks: z.string().trim().max(250, 'Remarks must be under 250 characters').optional(),
})

export type RtoBookingValues = z.infer<typeof rtoBookingSchema>


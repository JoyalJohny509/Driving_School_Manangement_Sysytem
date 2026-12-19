import { z } from 'zod'

export const paymentRecordSchema = z.object({
  enrollmentId: z.string().min(1, 'Please select an enrollment'),
  category: z.enum([
    'course_fee',
    'extra_lesson',
    'refresher_lesson',
    'licence_service',
  ]),
  amount: z
    .number()
    .positive('School fee amount must be greater than ₹0'),
  govtFeeAmount: z
    .number()
    .min(0, 'Government fee cannot be negative'),
  paymentMode: z.enum(['cash', 'upi', 'card', 'bank_transfer']),
  paymentDate: z.string().min(4, 'Payment date is required'),
  transactionRef: z
    .string()
    .trim()
    .min(3, 'Enter a receipt or transaction reference'),
  remarks: z
    .string()
    .trim()
    .max(250, 'Remarks must be under 250 characters')
    .optional(),
})

export type PaymentRecordFormValues = z.infer<typeof paymentRecordSchema>


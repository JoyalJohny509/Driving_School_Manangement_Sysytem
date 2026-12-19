import { z } from 'zod'

export const paymentRecordSchema = z.object({
  enrollmentId: z.string().min(1, 'Please select an enrollment'),
  amount: z
    .number()
    .positive('Payment amount must be greater than ₹0'),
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


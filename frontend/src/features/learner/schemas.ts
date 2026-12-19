import { z } from 'zod'

const phoneRegex = /^[+]?[\d\s()-]{8,16}$/

export const learnerProfileUpdateSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Enter a valid phone number (8–16 digits)'),
  email: z.string().trim().email('Enter a valid email address'),
  address: z
    .string()
    .trim()
    .min(5, 'Address must be at least 5 characters'),
  emergencyContact: z
    .string()
    .trim()
    .regex(phoneRegex, 'Enter a valid emergency contact number'),
})

export type LearnerProfileUpdateValues = z.infer<
  typeof learnerProfileUpdateSchema
>


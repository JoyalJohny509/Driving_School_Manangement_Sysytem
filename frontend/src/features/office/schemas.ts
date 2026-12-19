import { z } from 'zod'

export const COURSE_OPTIONS = [
  'Car Learner (20 × 45m)',
  'Car + Licence (20 × 45m + RTO)',
  'Two-Wheeler (10 × 30m)',
  'Refresher (₹700/hr)',
] as const

const phoneRegex = /^[+]?[\d\s()-]{8,16}$/

export const enquiryFormSchema = z.object({
  learnerName: z
    .string()
    .trim()
    .min(2, 'Learner name must be at least 2 characters'),
  age: z
    .number()
    .int()
    .min(16, 'Learner must be at least 16 years old')
    .max(90, 'Enter a valid age'),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Enter a valid phone number (8–16 digits)'),
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .or(z.literal('')),
  preferredVehicle: z.enum(['car', 'two-wheeler']),
  licenceStatus: z.enum(['none', 'applied', 'learners_permit', 'expired']),
  preferredPickupLocation: z
    .string()
    .trim()
    .min(3, 'Pickup location must be at least 3 characters'),
  preferredPickupTime: z
    .string()
    .trim()
    .min(2, 'Please specify a preferred pickup time'),
  courseInterest: z.string().trim().min(2, 'Select a course of interest'),
  source: z.enum(['walk-in', 'phone', 'whatsapp']),
  status: z.enum(['new', 'contacted', 'trial', 'converted', 'lost']),
  needsWomanInstructor: z.boolean(),
  trialLessonRequested: z.boolean(),
  notes: z.string().trim().max(400, 'Notes must be under 400 characters').optional(),
})

export type EnquiryFormValues = z.infer<typeof enquiryFormSchema>

export const learnerFormSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters'),
    age: z
      .number()
      .int()
      .min(16, 'Learner must be at least 16 years old')
      .max(90, 'Enter a valid age'),
    phone: z
      .string()
      .trim()
      .regex(phoneRegex, 'Enter a valid phone number (8–16 digits)'),
    email: z.string().trim().email('Enter a valid email address'),
    dateOfBirth: z.string().trim().min(4, 'Date of birth is required'),
    address: z
      .string()
      .trim()
      .min(5, 'Residential address must be at least 5 characters'),
    emergencyContact: z
      .string()
      .trim()
      .regex(phoneRegex, 'Enter a valid emergency contact number'),
    guardianPhone: z
      .string()
      .trim()
      .regex(phoneRegex, 'Enter a valid guardian phone number')
      .or(z.literal(''))
      .optional(),
    vehiclePreference: z.enum(['car', 'two-wheeler']),
    needsWomanInstructor: z.boolean(),
    licenceStatus: z.enum(['none', 'applied', 'learners_permit', 'permanent']),
    licenceNumber: z.string().trim().optional(),
    licenceExpiry: z.string().trim().optional(),
    enrolledCourse: z.string().trim().min(2, 'Please select an enrolled course'),
    totalLessons: z.number().int().min(1, 'At least 1 lesson required').max(60),
    pendingAmount: z.number().min(0, 'Pending amount cannot be negative'),
    status: z.enum(['active', 'completed', 'paused']),
  })
  .superRefine((data, ctx) => {
    if (
      (data.licenceStatus === 'learners_permit' ||
        data.licenceStatus === 'permanent') &&
      (!data.licenceNumber || data.licenceNumber.trim().length < 4)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['licenceNumber'],
        message: 'Licence number is required when a permit/licence is held',
      })
    }
  })

export type LearnerFormValues = z.infer<typeof learnerFormSchema>


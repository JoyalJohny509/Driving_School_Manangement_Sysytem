import { z } from 'zod'
import type { CourseCatalogItem } from './enrollmentTypes'

export const ENROLLMENT_COURSES: CourseCatalogItem[] = [
  {
    id: 'CRS-CAR-20',
    name: 'Comprehensive Car (20 Lessons)',
    vehicleType: 'car',
    price: 8500,
    includedLessons: 20,
    description: 'Full city, parking, and highway confidence training',
  },
  {
    id: 'CRS-CAR-10',
    name: 'Fast-Track Car (10 Lessons)',
    vehicleType: 'car',
    price: 5200,
    includedLessons: 10,
    description: 'Accelerated car refresher & road-test prep',
  },
  {
    id: 'CRS-2W-8',
    name: 'Two-Wheeler Gearless (10 Lessons)',
    vehicleType: 'two-wheeler',
    price: 3200,
    includedLessons: 10,
    description: 'Balance, traffic navigation, and braking control',
  },
  {
    id: 'CRS-2W-10',
    name: 'Two-Wheeler Geared (10 Lessons)',
    vehicleType: 'two-wheeler',
    price: 3800,
    includedLessons: 10,
    description: 'Clutch shifting, cornering, and urban riding',
  },
]

export const REGISTRATION_FEE = 500

export const enrollmentFormSchema = z
  .object({
    learnerId: z.string().min(1, 'Please select an existing learner'),
    courseId: z.string().min(1, 'Please select a course'),
    pickupLocation: z
      .string()
      .trim()
      .min(3, 'Pickup location must be at least 3 characters'),
    preferredTime: z
      .string()
      .trim()
      .min(2, 'Please specify a preferred time slot'),
    discount: z
      .number()
      .min(0, 'Discount cannot be negative')
      .max(5000, 'Discount cannot exceed ₹5,000'),
    paidAmount: z.number().min(0, 'Paid amount cannot be negative'),
    paymentMode: z.enum(['cash', 'upi', 'card', 'bank_transfer']),
    status: z.enum([
      'draft',
      'pending_documents',
      'pending_payment',
      'active',
      'completed',
      'cancelled',
    ]),
    signatureDataUrl: z.string().nullable(),
  })
  .superRefine((data, ctx) => {
    const course = ENROLLMENT_COURSES.find((c) => c.id === data.courseId)
    if (course) {
      const totalFee = Math.max(
        0,
        course.price + REGISTRATION_FEE - data.discount
      )
      if (data.paidAmount > totalFee) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paidAmount'],
          message: `Paid amount cannot exceed total fee (₹${totalFee.toLocaleString('en-IN')})`,
        })
      }
    }
    if (
      (data.status === 'active' || data.status === 'completed') &&
      !data.signatureDataUrl
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['signatureDataUrl'],
        message: 'Learner digital signature is required to activate enrollment',
      })
    }
  })

export type EnrollmentFormValues = z.infer<typeof enrollmentFormSchema>


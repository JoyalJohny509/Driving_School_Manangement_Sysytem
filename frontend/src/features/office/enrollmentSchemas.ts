import { z } from 'zod'
import type { CourseCatalogItem } from './enrollmentTypes'

export const ENROLLMENT_COURSES: CourseCatalogItem[] = [
  {
    id: 'CRS-CAR-20',
    name: 'Car Learner (20 × 45m)',
    vehicleType: 'car',
    price: 7500,
    includedLessons: 20,
    description: '20 dual-control city, hill-start, parking & road-sign lessons',
  },
  {
    id: 'CRS-CAR-10',
    name: 'Car + Licence (20 × 45m + RTO)',
    vehicleType: 'car',
    price: 10500,
    includedLessons: 20,
    description: 'Full car course plus LL/DL RTO processing & test-day car',
  },
  {
    id: 'CRS-2W-8',
    name: 'Two-Wheeler (10 × 30m)',
    vehicleType: 'two-wheeler',
    price: 3500,
    includedLessons: 10,
    description: '10 scooter balance, figure-8 cone track & braking lessons',
  },
  {
    id: 'CRS-2W-10',
    name: 'Refresher (₹700/hr)',
    vehicleType: 'car',
    price: 700,
    includedLessons: 1,
    description: 'Single hourly refresher session for licensed drivers',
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


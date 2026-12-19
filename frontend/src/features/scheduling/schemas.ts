import { z } from 'zod'

const phoneRegex = /^[+]?[\d\s()-]{8,16}$/

export const instructorFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Instructor name must be at least 2 characters'),
    phone: z
      .string()
      .trim()
      .regex(phoneRegex, 'Enter a valid phone number (8–16 digits)'),
    email: z.string().trim().email('Enter a valid email address'),
    specialization: z.enum(['car', 'scooter', 'both']),
    assignedVehicleId: z.string(),
    availableFrom: z.string().min(4, 'Start availability time is required'),
    availableTo: z.string().min(4, 'End availability time is required'),
    status: z.enum(['active', 'inactive']),
  })
  .superRefine((data, ctx) => {
    if (data.availableFrom >= data.availableTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['availableTo'],
        message: 'End time must be after start time',
      })
    }
  })

export type InstructorFormValues = z.infer<typeof instructorFormSchema>

export const lessonFormSchema = z.object({
  learnerId: z.string().min(1, 'Please select a learner'),
  instructorId: z.string().min(1, 'Please select an instructor'),
  vehicleId: z.string().min(1, 'Please select a vehicle'),
  courseId: z.string().min(1, 'Please select a course'),
  lessonType: z.enum(['car', 'scooter', 'refresher', 'extra']),
  date: z.string().min(4, 'Please select a lesson date'),
  startTime: z.string().min(4, 'Please select a start time'),
  durationMinutes: z
    .number()
    .int()
    .min(15, 'Minimum duration is 15 minutes')
    .max(180, 'Maximum duration is 180 minutes'),
  pickupLocation: z
    .string()
    .trim()
    .min(3, 'Pickup location must be at least 3 characters'),
  notes: z.string().trim().max(250, 'Notes must be under 250 characters').optional(),
})

export type LessonFormValues = z.infer<typeof lessonFormSchema>


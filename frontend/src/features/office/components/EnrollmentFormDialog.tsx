import { lazy, Suspense, useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { WorkflowStepper } from '@/components/shared/WorkflowStepper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import {
  ENROLLMENT_COURSES,
  enrollmentFormSchema,
  REGISTRATION_FEE,
  type EnrollmentFormValues,
} from '../enrollmentSchemas'
import type { Enrollment, EnrollmentDocument } from '../enrollmentTypes'
import { useCourses, useCreateEnrollment, useLearners } from '../hooks/useOfficeQueries'
import { DocumentUploadSection } from './DocumentUploadSection'
import { SignaturePadSection } from './SignaturePadSection'

const CourseVignette3D = lazy(
  () => import('@/components/three/CourseVignette3D')
)

interface EnrollmentFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultLearnerId?: string
  onCreated?: (enrollment: Enrollment) => void
}

export function EnrollmentFormDialog({
  open,
  onOpenChange,
  defaultLearnerId,
  onCreated,
}: EnrollmentFormDialogProps) {
  const { data: learners = [] } = useLearners()
  const { data: coursesData = [] } = useCourses()
  const courses = coursesData.length > 0 ? coursesData : ENROLLMENT_COURSES
  const createEnrollment = useCreateEnrollment()
  const [documents, setDocuments] = useState<EnrollmentDocument[]>([])

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EnrollmentFormValues>({
    resolver: zodResolver(enrollmentFormSchema),
    defaultValues: {
      learnerId: '',
      courseId: ENROLLMENT_COURSES[0].id,
      pickupLocation: '',
      preferredTime: '08:00 AM',
      discount: 0,
      paidAmount: 0,
      paymentMode: 'upi',
      status: 'active',
      signatureDataUrl: null,
    },
  })

  const selectedLearnerId = useWatch({ control, name: 'learnerId' })
  const selectedCourseId = useWatch({ control, name: 'courseId' })
  const discount = Number(useWatch({ control, name: 'discount' }) || 0)
  const paidAmount = Number(useWatch({ control, name: 'paidAmount' }) || 0)
  const signatureDataUrl = useWatch({ control, name: 'signatureDataUrl' })

  const selectedCourse =
    courses.find((c) => c.id === selectedCourseId) ?? courses[0]

  const totalFee = Math.max(
    0,
    selectedCourse.price + REGISTRATION_FEE - discount
  )
  const balance = Math.max(0, totalFee - paidAmount)

  useEffect(() => {
    if (!open || !defaultLearnerId) return
    setValue('learnerId', defaultLearnerId, { shouldValidate: true })
  }, [open, defaultLearnerId, setValue])

  useEffect(() => {
    if (!open || coursesData.length === 0) return
    const exists = coursesData.some((c) => c.id === selectedCourseId)
    if (!exists) {
      setValue('courseId', coursesData[0].id, { shouldValidate: true })
    }
  }, [open, coursesData, selectedCourseId, setValue])

  useEffect(() => {
    if (!selectedLearnerId) return
    const learner = learners.find((l) => l.id === selectedLearnerId)
    if (learner) {
      setValue('pickupLocation', learner.address, { shouldValidate: true })
    }
  }, [selectedLearnerId, learners, setValue])

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset()
      setDocuments([])
    }
    onOpenChange(nextOpen)
  }

  const onSubmit = async (values: EnrollmentFormValues) => {
    const created = await createEnrollment.mutateAsync({ values, documents })
    handleClose(false)
    onCreated?.(created)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>New Course Enrollment</DialogTitle>
          <DialogDescription>
            Select an existing learner, assign a course, upload documents, and
            capture their digital signature.
          </DialogDescription>
        </DialogHeader>

        <WorkflowStepper currentStep={3} />

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Learner & Course Selection */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="enr-learner">Existing Learner *</Label>
              <Select
                id="enr-learner"
                aria-invalid={Boolean(errors.learnerId)}
                {...register('learnerId')}
              >
                <option value="">-- Select a learner --</option>
                {learners.map((learner) => (
                  <option key={learner.id} value={learner.id}>
                    {learner.fullName} ({learner.id})
                  </option>
                ))}
              </Select>
              {errors.learnerId && (
                <p className="text-xs text-destructive">
                  {errors.learnerId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="enr-course">Course *</Label>
              <Select
                id="enr-course"
                aria-invalid={Boolean(errors.courseId)}
                {...register('courseId')}
              >
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name} — ₹{course.price.toLocaleString('en-IN')}
                  </option>
                ))}
              </Select>
              {errors.courseId && (
                <p className="text-xs text-destructive">
                  {errors.courseId.message}
                </p>
              )}
            </div>
          </div>

          {/* Course Highlights + Borderless 3D Vignette */}
          <div className="grid items-center gap-4 rounded-lg border border-border bg-background/60 p-4 sm:grid-cols-12">
            <div className="space-y-2.5 text-xs sm:col-span-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">
                  {selectedCourse.name}
                </span>
                <Badge variant="outline" className="capitalize">
                  {selectedCourse.vehicleType}
                </Badge>
              </div>
              <p className="text-muted-foreground">
                {selectedCourse.description}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Badge variant="secondary" className="tabular-nums">
                  {selectedCourse.includedLessons} Lessons
                </Badge>
                <Badge variant="default" className="tabular-nums">
                  ₹{selectedCourse.price.toLocaleString('en-IN')}
                </Badge>
              </div>
            </div>
            <div className="sm:col-span-6">
              <Suspense
                fallback={<Skeleton className="h-[210px] w-full rounded-lg" />}
              >
                <CourseVignette3D courseId={selectedCourse.id} vehicleType={selectedCourse.vehicleType} courseName={selectedCourse.name} />
              </Suspense>
            </div>
          </div>

          {/* Pickup & Schedule */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="enr-pickup">Pickup Location *</Label>
              <Input
                id="enr-pickup"
                placeholder="Indiranagar 12th Main, Bengaluru"
                aria-invalid={Boolean(errors.pickupLocation)}
                {...register('pickupLocation')}
              />
              {errors.pickupLocation && (
                <p className="text-xs text-destructive">
                  {errors.pickupLocation.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="enr-time">Preferred Time *</Label>
              <Input
                id="enr-time"
                placeholder="08:00 AM"
                aria-invalid={Boolean(errors.preferredTime)}
                {...register('preferredTime')}
              />
              {errors.preferredTime && (
                <p className="text-xs text-destructive">
                  {errors.preferredTime.message}
                </p>
              )}
            </div>
          </div>

          {/* Fee Breakdown & Payment */}
          <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
            <div className="space-y-2 text-sm">
              <h4 className="font-semibold">Fee Breakdown</h4>
              <div className="flex justify-between text-muted-foreground">
                <span>Course Fee</span>
                <span>₹{selectedCourse.price.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Registration &amp; Materials</span>
                <span>₹{REGISTRATION_FEE.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Total Fee</span>
                <span className="tabular-nums">
                  ₹{totalFee.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Paid Now</span>
                <span>₹{paidAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-semibold text-amber-700 dark:text-amber-400">
                <span>Remaining Balance</span>
                <span>₹{balance.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="enr-paid">Partial / Full Paid (₹)</Label>
                  <Input
                    id="enr-paid"
                    type="number"
                    aria-invalid={Boolean(errors.paidAmount)}
                    {...register('paidAmount', { valueAsNumber: true })}
                  />
                  {errors.paidAmount && (
                    <p className="text-xs text-destructive">
                      {errors.paidAmount.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="enr-mode">Payment Mode</Label>
                  <Select id="enr-mode" {...register('paymentMode')}>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="enr-status">Enrollment Status</Label>
                <Select id="enr-status" {...register('status')}>
                  <option value="draft">Draft</option>
                  <option value="pending_documents">Pending Documents</option>
                  <option value="pending_payment">Pending Payment</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
              </div>
            </div>
          </div>

          <Separator />

          {/* Documents */}
          <DocumentUploadSection
            documents={documents}
            onChange={setDocuments}
          />

          <Separator />

          {/* Digital Signature */}
          <SignaturePadSection
            value={signatureDataUrl}
            onChange={(val) =>
              setValue('signatureDataUrl', val, { shouldValidate: true })
            }
            error={errors.signatureDataUrl?.message}
          />

          {createEnrollment.isError && (
            <p className="text-xs text-destructive">
              Failed to save enrollment. Please try again.
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleClose(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || createEnrollment.isPending}
            >
              {createEnrollment.isPending
                ? 'Saving Enrollment...'
                : 'Submit Enrollment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


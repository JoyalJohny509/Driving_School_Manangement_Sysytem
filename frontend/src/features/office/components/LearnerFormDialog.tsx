import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { WorkflowStepper } from '@/components/shared/WorkflowStepper'
import { ApiError } from '@/lib/api/client'
import { calculateAgeFromDob } from '../utils/age'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { useCreateLearner } from '../hooks/useOfficeQueries'
import {
  COURSE_OPTIONS,
  learnerFormSchema,
  type LearnerFormValues,
} from '../schemas'
import type { Enquiry, Learner } from '../types'

interface LearnerFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When provided, pre-fills learner enrolment from an existing enquiry */
  sourceEnquiry?: Enquiry | null
  onConverted?: (learner: Learner) => void
}

function getDefaultLessonsForCourse(course: string): number {
  if (course.includes('20')) return 20
  if (course.includes('10')) return 10
  if (course.includes('8')) return 8
  if (course.includes('6')) return 6
  return 15
}

export function LearnerFormDialog({
  open,
  onOpenChange,
  sourceEnquiry,
  onConverted,
}: LearnerFormDialogProps) {
  const createLearner = useCreateLearner()
  const isConversion = Boolean(sourceEnquiry)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<LearnerFormValues>({
    resolver: zodResolver(learnerFormSchema),
    defaultValues: {
      fullName: '',
      age: 22,
      phone: '',
      email: '',
      dateOfBirth: '',
      address: '',
      emergencyContact: '',
      vehiclePreference: 'car',
      needsWomanInstructor: false,
      licenceStatus: 'none',
      licenceNumber: '',
      licenceExpiry: '',
      enrolledCourse: COURSE_OPTIONS[0],
      totalLessons: 20,
      pendingAmount: 0,
      status: 'active',
    },
  })

  useEffect(() => {
    if (!open) return
    setSubmitError(null)
    if (sourceEnquiry) {
      const mappedLicence =
        sourceEnquiry.licenceStatus === 'expired'
          ? 'none'
          : sourceEnquiry.licenceStatus
      reset({
        fullName: sourceEnquiry.learnerName,
        age: sourceEnquiry.age >= 16 ? sourceEnquiry.age : 18,
        phone: sourceEnquiry.phone,
        email: sourceEnquiry.email || '',
        dateOfBirth: '',
        address: sourceEnquiry.preferredPickupLocation,
        emergencyContact: '',
        vehiclePreference: sourceEnquiry.preferredVehicle,
        needsWomanInstructor: sourceEnquiry.needsWomanInstructor,
        licenceStatus: mappedLicence,
        licenceNumber: '',
        licenceExpiry: '',
        enrolledCourse: sourceEnquiry.courseInterest,
        totalLessons: getDefaultLessonsForCourse(sourceEnquiry.courseInterest),
        pendingAmount: 4500,
        status: 'active',
      })
    } else {
      reset({
        fullName: '',
        age: 22,
        phone: '',
        email: '',
        dateOfBirth: '',
        address: '',
        emergencyContact: '',
        vehiclePreference: 'car',
        needsWomanInstructor: false,
        licenceStatus: 'none',
        licenceNumber: '',
        licenceExpiry: '',
        enrolledCourse: COURSE_OPTIONS[0],
        totalLessons: 20,
        pendingAmount: 0,
        status: 'active',
      })
    }
  }, [open, sourceEnquiry, reset])

  const licenceStatus = useWatch({ control, name: 'licenceStatus' })
  const watchedDob = useWatch({ control, name: 'dateOfBirth' })
  const computedAge = calculateAgeFromDob(watchedDob)
  const requiresLicenceNumber =
    licenceStatus === 'learners_permit' || licenceStatus === 'permanent'

  const onSubmit = async (values: LearnerFormValues) => {
    setSubmitError(null)
    if (watchedDob && computedAge === null) {
      setSubmitError('Date of birth must be a valid date in the past.')
      return
    }
    try {
      const created = await createLearner.mutateAsync({
        values,
        sourceEnquiryId: sourceEnquiry?.id,
      })
      onOpenChange(false)
      onConverted?.(created)
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(`HTTP ${err.status} (${err.code}): ${err.message}`)
      } else if (err instanceof Error) {
        setSubmitError(err.message)
      } else {
        setSubmitError('Failed to save learner. Please check form fields.')
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isConversion
              ? 'Convert Enquiry to Learner Enrolment'
              : 'Add New Learner'}
          </DialogTitle>
          <DialogDescription>
            {isConversion
              ? 'Review pre-filled details from the enquiry and complete enrolment fields.'
              : 'Register a learner with contact, licence, and course details.'}
          </DialogDescription>
        </DialogHeader>

        <WorkflowStepper currentStep={2} />

        {sourceEnquiry && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="size-4 text-primary" />
              <span>
                Converting enquiry: <strong>{sourceEnquiry.learnerName}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Badge variant="outline">Enquiry</Badge>
              <ArrowRight className="size-3" />
              <Badge variant="success">Enrolled Learner</Badge>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {submitError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {submitError}
            </div>
          )}
          {/* Personal Information */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="lrn-name">Full Name *</Label>
              <Input
                id="lrn-name"
                placeholder="e.g. Aarav Mehta"
                aria-invalid={Boolean(errors.fullName)}
                {...register('fullName')}
              />
              {errors.fullName && (
                <p className="text-xs text-destructive">
                  {errors.fullName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Age (auto)</Label>
              <div className="flex h-9 items-center rounded-md border border-border bg-muted/40 px-3 text-sm font-medium text-foreground tabular-nums">
                {computedAge !== null ? `${computedAge} yrs` : '—'}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lrn-dob">Date of Birth *</Label>
              <Input
                id="lrn-dob"
                type="date"
                aria-invalid={Boolean(errors.dateOfBirth)}
                {...register('dateOfBirth')}
              />
              {errors.dateOfBirth && (
                <p className="text-xs text-destructive">
                  {errors.dateOfBirth.message}
                </p>
              )}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              className="size-4 rounded border"
              {...register('needsWomanInstructor')}
            />
            <span>Prefer Woman Instructor</span>
          </label>

          {/* Contact Details */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="lrn-phone">Phone *</Label>
              <Input
                id="lrn-phone"
                placeholder="+91 98860 11223"
                aria-invalid={Boolean(errors.phone)}
                {...register('phone')}
              />
              {errors.phone && (
                <p className="text-xs text-destructive">
                  {errors.phone.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lrn-email">Email *</Label>
              <Input
                id="lrn-email"
                type="email"
                placeholder="aarav@example.com"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lrn-emergency">Guardian / Emergency Phone *</Label>
              <Input
                id="lrn-emergency"
                placeholder="+91 98860 99001"
                aria-invalid={Boolean(errors.emergencyContact)}
                {...register('emergencyContact')}
              />
              {errors.emergencyContact && (
                <p className="text-xs text-destructive">
                  {errors.emergencyContact.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lrn-address">Address / Pickup Area *</Label>
            <Input
              id="lrn-address"
              placeholder="42, 12th Main, Indiranagar, Bengaluru"
              aria-invalid={Boolean(errors.address)}
              {...register('address')}
            />
            {errors.address && (
              <p className="text-xs text-destructive">
                {errors.address.message}
              </p>
            )}
          </div>

          {/* Vehicle & Licence */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lrn-vehicle">Vehicle Preference *</Label>
              <Select id="lrn-vehicle" {...register('vehiclePreference')}>
                <option value="car">Car</option>
                <option value="two-wheeler">Two-Wheeler</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lrn-licence-status">Licence Status *</Label>
              <Select id="lrn-licence-status" {...register('licenceStatus')}>
                <option value="none">No Licence</option>
                <option value="applied">Applied</option>
                <option value="learners_permit">Learner&apos;s Permit</option>
                <option value="permanent">Permanent Licence</option>
              </Select>
            </div>
          </div>

          {requiresLicenceNumber && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="lrn-licence-no">Licence Number *</Label>
                <Input
                  id="lrn-licence-no"
                  placeholder="KA03-LL-2026-88412"
                  aria-invalid={Boolean(errors.licenceNumber)}
                  {...register('licenceNumber')}
                />
                {errors.licenceNumber && (
                  <p className="text-xs text-destructive">
                    {errors.licenceNumber.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lrn-licence-exp">Licence Expiry</Label>
                <Input
                  id="lrn-licence-exp"
                  type="date"
                  {...register('licenceExpiry')}
                />
              </div>
            </div>
          )}

          {/* Course & Fees */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label htmlFor="lrn-course">Enrolled Course *</Label>
              <Select id="lrn-course" {...register('enrolledCourse')}>
                {COURSE_OPTIONS.map((course) => (
                  <option key={course} value={course}>
                    {course}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lrn-lessons">Total Lessons *</Label>
              <Input
                id="lrn-lessons"
                type="number"
                aria-invalid={Boolean(errors.totalLessons)}
                {...register('totalLessons', { valueAsNumber: true })}
              />
              {errors.totalLessons && (
                <p className="text-xs text-destructive">
                  {errors.totalLessons.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lrn-pending">Pending Fee (₹)</Label>
              <Input
                id="lrn-pending"
                type="number"
                aria-invalid={Boolean(errors.pendingAmount)}
                {...register('pendingAmount', { valueAsNumber: true })}
              />
              {errors.pendingAmount && (
                <p className="text-xs text-destructive">
                  {errors.pendingAmount.message}
                </p>
              )}
            </div>
          </div>

          {createLearner.isError && (
            <p className="text-xs text-destructive">
              Could not complete learner enrolment. Please try again.
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || createLearner.isPending}
            >
              {createLearner.isPending
                ? 'Enrolling...'
                : isConversion
                  ? 'Confirm & Convert to Learner'
                  : 'Create Learner'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


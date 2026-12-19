import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { ApiError } from '@/lib/api/client'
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
import { Textarea } from '@/components/ui/textarea'
import { useCreateEnquiry } from '../hooks/useOfficeQueries'
import {
  COURSE_OPTIONS,
  enquiryFormSchema,
  type EnquiryFormValues,
} from '../schemas'

interface EnquiryFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function EnquiryFormDialog({
  open,
  onOpenChange,
}: EnquiryFormDialogProps) {
  const createEnquiry = useCreateEnquiry()
  const [submitError, setSubmitError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EnquiryFormValues>({
    resolver: zodResolver(enquiryFormSchema),
    defaultValues: {
      learnerName: '',
      age: 22,
      phone: '',
      email: '',
      preferredVehicle: 'car',
      licenceStatus: 'none',
      preferredPickupLocation: '',
      preferredPickupTime: '08:00 AM',
      courseInterest: COURSE_OPTIONS[0],
      source: 'walk-in',
      status: 'new',
      needsWomanInstructor: false,
      trialLessonRequested: false,
      notes: '',
    },
  })

  const onSubmit = async (values: EnquiryFormValues) => {
    setSubmitError(null)
    try {
      await createEnquiry.mutateAsync(values)
      reset()
      onOpenChange(false)
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(`HTTP ${err.status} (${err.code}): ${err.message}`)
      } else if (err instanceof Error) {
        setSubmitError(err.message)
      } else {
        setSubmitError('Failed to save enquiry. Please check the form fields.')
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New Learner Enquiry</DialogTitle>
          <DialogDescription>
            Capture lead details, vehicle preference, and preferred pickup slot.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {submitError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {submitError}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="enq-name">Learner Name *</Label>
              <Input
                id="enq-name"
                placeholder="e.g. Ananya Sharma"
                aria-invalid={Boolean(errors.learnerName)}
                {...register('learnerName')}
              />
              {errors.learnerName && (
                <p className="text-xs text-destructive">
                  {errors.learnerName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="enq-age">Age *</Label>
              <Input
                id="enq-age"
                type="number"
                min={16}
                max={90}
                aria-invalid={Boolean(errors.age)}
                {...register('age', { valueAsNumber: true })}
              />
              {errors.age && (
                <p className="text-xs text-destructive">
                  {errors.age.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="enq-phone">Phone Number *</Label>
              <Input
                id="enq-phone"
                placeholder="+91 98450 22190"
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
              <Label htmlFor="enq-email">Email</Label>
              <Input
                id="enq-email"
                type="email"
                placeholder="ananya@example.com"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="enq-source">Enquiry Source *</Label>
              <Select id="enq-source" {...register('source')}>
                <option value="walk-in">Walk-in</option>
                <option value="phone">Phone</option>
                <option value="whatsapp">WhatsApp</option>
              </Select>
            </div>
            <div className="flex flex-col justify-end gap-2 pb-1 text-xs">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  className="size-4 rounded border"
                  {...register('needsWomanInstructor')}
                />
                <span>Needs Woman Instructor</span>
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  className="size-4 rounded border"
                  {...register('trialLessonRequested')}
                />
                <span>Trial Lesson Requested (Nervous Beginner)</span>
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="enq-vehicle">Preferred Vehicle *</Label>
              <Select id="enq-vehicle" {...register('preferredVehicle')}>
                <option value="car">Car</option>
                <option value="two-wheeler">Two-Wheeler</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="enq-licence">Existing Licence Status *</Label>
              <Select id="enq-licence" {...register('licenceStatus')}>
                <option value="none">No Licence</option>
                <option value="applied">Applied</option>
                <option value="learners_permit">Learner&apos;s Permit</option>
                <option value="expired">Expired</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="enq-pickup">Preferred Pickup Location *</Label>
              <Input
                id="enq-pickup"
                placeholder="Indiranagar 100ft Road"
                aria-invalid={Boolean(errors.preferredPickupLocation)}
                {...register('preferredPickupLocation')}
              />
              {errors.preferredPickupLocation && (
                <p className="text-xs text-destructive">
                  {errors.preferredPickupLocation.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="enq-time">Preferred Pickup Time *</Label>
              <Input
                id="enq-time"
                placeholder="07:30 AM"
                aria-invalid={Boolean(errors.preferredPickupTime)}
                {...register('preferredPickupTime')}
              />
              {errors.preferredPickupTime && (
                <p className="text-xs text-destructive">
                  {errors.preferredPickupTime.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="enq-course">Course Interest *</Label>
              <Select id="enq-course" {...register('courseInterest')}>
                {COURSE_OPTIONS.map((course) => (
                  <option key={course} value={course}>
                    {course}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="enq-status">Initial Status *</Label>
              <Select id="enq-status" {...register('status')}>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="trial">Trial</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="enq-notes">Notes</Label>
            <Textarea
              id="enq-notes"
              placeholder="Schedule preferences, licence assistance needed, etc."
              {...register('notes')}
            />
            {errors.notes && (
              <p className="text-xs text-destructive">{errors.notes.message}</p>
            )}
          </div>

          {createEnquiry.isError && (
            <p className="text-xs text-destructive">
              Failed to save enquiry. Please try again.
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
              disabled={isSubmitting || createEnquiry.isPending}
            >
              {createEnquiry.isPending ? 'Saving...' : 'Save Enquiry'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


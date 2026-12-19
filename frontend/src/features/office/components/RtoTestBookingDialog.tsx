import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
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
import { Textarea } from '@/components/ui/textarea'
import { ApiError } from '@/lib/api/client'
import {
  useScheduledLessons,
  useVehicles,
} from '@/features/scheduling/hooks/useSchedulingQueries'
import { useBookRtoTest } from '../hooks/useOfficeQueries'
import {
  RTO_LOCATIONS,
  rtoBookingSchema,
  type RtoBookingValues,
} from '../licenceSchemas'
import type { LicenceRecord } from '../licenceTypes'

interface RtoTestBookingDialogProps {
  record: LicenceRecord | null
  isRetest?: boolean
  onOpenChange: (open: boolean) => void
}

export function RtoTestBookingDialog({
  record,
  isRetest = false,
  onOpenChange,
}: RtoTestBookingDialogProps) {
  const bookTest = useBookRtoTest()
  const { data: vehicles = [] } = useVehicles()
  const { data: lessons = [] } = useScheduledLessons()
  const [selectedTestVehicle, setSelectedTestVehicle] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RtoBookingValues>({
    resolver: zodResolver(rtoBookingSchema),
    defaultValues: {
      testDate: '',
      timeSlot: '09:30 AM',
      rtoLocation: RTO_LOCATIONS[0],
      bookingReference: '',
      remarks: '',
    },
  })

  useEffect(() => {
    if (!record) return
    const practicedLesson = lessons.find((l) => l.learnerId === record.learnerId)
    const practicedReg = practicedLesson?.vehicleRegistration ?? ''
    setSelectedTestVehicle(practicedReg)
    reset({
      testDate: '',
      timeSlot: '09:30 AM',
      rtoLocation: RTO_LOCATIONS[0],
      bookingReference: `SARATHI-${record.learnerId}-${record.rtoTests.length + 1}`,
      remarks: isRetest
        ? `Retest scheduled after previous failed attempt.${practicedReg ? ` Practised car: ${practicedReg}` : ''}`
        : practicedReg
          ? `Same-car request: ${practicedReg}`
          : '',
    })
  }, [record, isRetest, lessons, reset])

  if (!record) return null

  const nextAttempt = record.rtoTests.length + 1

  const onSubmit = async (values: RtoBookingValues) => {
    await bookTest.mutateAsync({
      licenceId: record.id,
      values,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={Boolean(record)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>
              {isRetest ? 'Schedule RTO Retest' : 'Book RTO Driving Test'}
            </DialogTitle>
            <Badge variant="secondary">Attempt #{nextAttempt}</Badge>
          </div>
          <DialogDescription>
            {record.learnerName} ({record.learnerId}) · Licence:{' '}
            {record.licenceNumber}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rto-date">Test Date *</Label>
              <Input
                id="rto-date"
                type="date"
                aria-invalid={Boolean(errors.testDate)}
                {...register('testDate')}
              />
              {errors.testDate && (
                <p className="text-xs text-destructive">
                  {errors.testDate.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rto-time">Time Slot *</Label>
              <Input
                id="rto-time"
                placeholder="09:30 AM"
                aria-invalid={Boolean(errors.timeSlot)}
                {...register('timeSlot')}
              />
              {errors.timeSlot && (
                <p className="text-xs text-destructive">
                  {errors.timeSlot.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rto-location">RTO Test Location *</Label>
            <Select id="rto-location" {...register('rtoLocation')}>
              {RTO_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rto-ref">Booking Reference *</Label>
            <Input
              id="rto-ref"
              placeholder="SARATHI-KA03-8821"
              aria-invalid={Boolean(errors.bookingReference)}
              {...register('bookingReference')}
            />
            {errors.bookingReference && (
              <p className="text-xs text-destructive">
                {errors.bookingReference.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rto-veh">
              Test-Day Vehicle (Same-Car Preference)
            </Label>
            <Select
              id="rto-veh"
              value={selectedTestVehicle}
              onChange={(e) => setSelectedTestVehicle(e.target.value)}
            >
              <option value="">Any available training vehicle</option>
              {vehicles
                .filter((v) => v.status !== 'under_maintenance')
                .map((v) => (
                  <option key={v.id} value={v.registrationNumber}>
                    {v.registrationNumber} — {v.model}
                  </option>
                ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rto-remarks">Remarks</Label>
            <Textarea
              id="rto-remarks"
              placeholder="Vehicle assigned, instructor escort, or retest notes..."
              {...register('remarks')}
            />
            {errors.remarks && (
              <p className="text-xs text-destructive">
                {errors.remarks.message}
              </p>
            )}
          </div>

          {bookTest.isError && (
            <div className="rounded-lg border border-status-conflict/30 bg-status-conflict-muted p-3 text-xs text-status-conflict-foreground">
              {bookTest.error instanceof ApiError
                ? `${
                    bookTest.error.code === 'LL_WAITING_RULE_VIOLATION'
                      ? '30-day RTO waiting rule (422): '
                      : bookTest.error.code === 'LL_EXPIRED'
                        ? '6-month LL expiry rule (422): '
                        : `${bookTest.error.code}: `
                  }${bookTest.error.message}`
                : bookTest.error instanceof Error
                  ? bookTest.error.message
                  : 'Failed to book RTO test. Please try again.'}
            </div>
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
              disabled={isSubmitting || bookTest.isPending}
            >
              {bookTest.isPending ? 'Booking...' : 'Confirm RTO Booking'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


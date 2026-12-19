import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, FileText } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { WorkflowStepper } from '@/components/shared/WorkflowStepper'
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
import { calculateGstBreakdown, DEMO_GST_CONFIG } from '../config/gstConfig'
import {
  useLearnerFeeSummaries,
  useRecordPayment,
} from '../hooks/usePaymentsQueries'
import { paymentRecordSchema, type PaymentRecordFormValues } from '../schemas'
import type { PaymentTransaction } from '../types'

interface RecordPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultEnrollmentId?: string
  onViewInvoice: (tx: PaymentTransaction) => void
}

export function RecordPaymentDialog({
  open,
  onOpenChange,
  defaultEnrollmentId,
  onViewInvoice,
}: RecordPaymentDialogProps) {
  const { data: summaries = [] } = useLearnerFeeSummaries()
  const recordPayment = useRecordPayment()
  const [confirmedTx, setConfirmedTx] = useState<PaymentTransaction | null>(
    null
  )

  const pendingEnrollments = summaries.filter((s) => s.remainingBalance > 0)

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PaymentRecordFormValues>({
    resolver: zodResolver(paymentRecordSchema),
    defaultValues: {
      enrollmentId: '',
      category: 'course_fee',
      amount: 0,
      govtFeeAmount: 0,
      paymentMode: 'upi',
      paymentDate: new Date().toISOString().split('T')[0],
      transactionRef: '',
      remarks: '',
    },
  })

  useEffect(() => {
    if (!open) return
    const target =
      pendingEnrollments.find((e) => e.enrollmentId === defaultEnrollmentId) ??
      pendingEnrollments[0]
    reset({
      enrollmentId: target?.enrollmentId ?? '',
      category: 'course_fee',
      amount: target ? Math.min(2500, target.remainingBalance) : 0,
      govtFeeAmount: 0,
      paymentMode: 'upi',
      paymentDate: new Date().toISOString().split('T')[0],
      transactionRef: `TXN-${Date.now().toString().slice(-6)}`,
      remarks: '',
    })
  }, [open, defaultEnrollmentId, reset]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setConfirmedTx(null)
    }
    onOpenChange(nextOpen)
  }

  const selectedEnrollmentId = useWatch({ control, name: 'enrollmentId' })
  const enteredAmount = Number(useWatch({ control, name: 'amount' }) || 0)
  const selectedSummary = summaries.find(
    (s) => s.enrollmentId === selectedEnrollmentId
  )
  // RTO fee is a GST-exempt statutory pass-through portion; remaining fee carries 18% GST
  const rtoFeePortion = Math.min(enteredAmount, 500)
  const taxableGross = Math.max(0, enteredAmount - rtoFeePortion)
  const gstPreview = calculateGstBreakdown(
    taxableGross,
    DEMO_GST_CONFIG.defaultGstRatePercent
  )

  const onSubmit = async (values: PaymentRecordFormValues) => {
    if (
      selectedSummary &&
      values.amount > selectedSummary.remainingBalance
    ) {
      setError('amount', {
        type: 'manual',
        message: `Amount cannot exceed remaining balance (₹${selectedSummary.remainingBalance.toLocaleString('en-IN')})`,
      })
      return
    }
    const created = await recordPayment.mutateAsync(values)
    setConfirmedTx(created)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {confirmedTx ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-5" />
                Payment Recorded Successfully
              </DialogTitle>
              <DialogDescription>
                Installment #{confirmedTx.installmentNumber} has been logged and
                a GST invoice generated.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2.5 rounded-lg border bg-muted/40 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Invoice Number</span>
                <span className="font-mono font-semibold">
                  {confirmedTx.invoiceNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Learner</span>
                <span className="font-medium">{confirmedTx.learnerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount Paid</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  ₹{confirmedTx.amount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Payment Mode</span>
                <Badge variant="outline" className="uppercase">
                  {confirmedTx.paymentMode.replace('_', ' ')}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Reference</span>
                <span className="font-mono text-xs">
                  {confirmedTx.transactionRef}
                </span>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                Done
              </Button>
              <Button
                onClick={() => {
                  handleOpenChange(false)
                  onViewInvoice(confirmedTx)
                }}
              >
                <FileText className="size-4" />
                View GST Invoice
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Record Fee Payment</DialogTitle>
              <DialogDescription>
                Record a full or partial installment against an active learner
                enrollment.
              </DialogDescription>
            </DialogHeader>

            <WorkflowStepper currentStep={5} />

            {pendingEnrollments.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                All learner enrollments are currently settled with zero pending
                balance.
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="pay-enr">Learner &amp; Enrollment *</Label>
                  <Select
                    id="pay-enr"
                    aria-invalid={Boolean(errors.enrollmentId)}
                    {...register('enrollmentId')}
                  >
                    {pendingEnrollments.map((item) => (
                      <option key={item.enrollmentId} value={item.enrollmentId}>
                        {item.learnerName} — {item.courseName} (Balance: ₹
                        {item.remainingBalance.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </Select>
                  {errors.enrollmentId && (
                    <p className="text-xs text-destructive">
                      {errors.enrollmentId.message}
                    </p>
                  )}
                </div>

                {selectedSummary && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3.5 py-2 text-xs">
                    <span>
                      Paid: ₹
                      {selectedSummary.paidAmount.toLocaleString('en-IN')} / ₹
                      {selectedSummary.totalFee.toLocaleString('en-IN')}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        Balance: ₹
                        {selectedSummary.remainingBalance.toLocaleString(
                          'en-IN'
                        )}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[11px]"
                        onClick={() =>
                          setValue(
                            'amount',
                            selectedSummary.remainingBalance,
                            { shouldValidate: true }
                          )
                        }
                      >
                        Pay Full
                      </Button>
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-cat">Payment Category *</Label>
                    <Select id="pay-cat" {...register('category')}>
                      <option value="course_fee">Course Fee</option>
                      <option value="extra_lesson">Extra Lesson</option>
                      <option value="refresher_lesson">Refresher Lesson</option>
                      <option value="licence_service">Licence Service</option>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pay-amount">School Fee (₹) *</Label>
                    <Input
                      id="pay-amount"
                      type="number"
                      aria-invalid={Boolean(errors.amount)}
                      {...register('amount', { valueAsNumber: true })}
                    />
                    {errors.amount && (
                      <p className="text-xs text-destructive">
                        {errors.amount.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pay-govt">Govt / RTO Fee (₹)</Label>
                    <Input
                      id="pay-govt"
                      type="number"
                      aria-invalid={Boolean(errors.govtFeeAmount)}
                      {...register('govtFeeAmount', { valueAsNumber: true })}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pay-mode">Payment Method *</Label>
                  <Select id="pay-mode" {...register('paymentMode')}>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-date">Payment Date *</Label>
                    <Input
                      id="pay-date"
                      type="date"
                      aria-invalid={Boolean(errors.paymentDate)}
                      {...register('paymentDate')}
                    />
                    {errors.paymentDate && (
                      <p className="text-xs text-destructive">
                        {errors.paymentDate.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pay-ref">Transaction Reference *</Label>
                    <Input
                      id="pay-ref"
                      placeholder="UPI-12345678"
                      aria-invalid={Boolean(errors.transactionRef)}
                      {...register('transactionRef')}
                    />
                    {errors.transactionRef && (
                      <p className="text-xs text-destructive">
                        {errors.transactionRef.message}
                      </p>
                    )}
                  </div>
                </div>

                {enteredAmount > 0 && (
                  <div className="space-y-1.5 rounded-lg border bg-card p-3 text-xs">
                    <div className="flex justify-between font-medium">
                      <span>Tax &amp; RTO Split Preview</span>
                      <span className="text-muted-foreground">
                        GST {DEMO_GST_CONFIG.defaultGstRatePercent}%
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>School Fee (taxable value)</span>
                      <span>₹{gstPreview.taxableAmount.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>CGST + SGST (18%)</span>
                      <span>₹{gstPreview.totalGst.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>RTO Fee (GST-exempt pass-through)</span>
                      <span>₹{rtoFeePortion.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="pay-remarks">Remarks</Label>
                  <Textarea
                    id="pay-remarks"
                    placeholder="Installment note or receipt details..."
                    {...register('remarks')}
                  />
                </div>

                {recordPayment.isError && (
                  <p className="text-xs text-destructive">
                    {recordPayment.error instanceof Error
                      ? recordPayment.error.message
                      : 'Failed to record payment.'}
                  </p>
                )}

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting || recordPayment.isPending}
                  >
                    {recordPayment.isPending
                      ? 'Recording...'
                      : 'Record Payment'}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}


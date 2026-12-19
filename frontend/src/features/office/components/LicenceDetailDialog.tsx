import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertTriangle,
  CalendarPlus,
  FileCheck2,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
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
import { Separator } from '@/components/ui/separator'
import {
  useUpdateLicenceRecord,
  useUpdateRtoTestStatus,
} from '../hooks/useOfficeQueries'
import {
  licenceUpdateSchema,
  type LicenceUpdateValues,
} from '../licenceSchemas'
import type { LicenceRecord, RtoTestStatus } from '../licenceTypes'
import {
  addSixMonths,
  evaluateLicenceEligibility,
} from '../utils/licenceEligibility'

interface LicenceDetailDialogProps {
  record: LicenceRecord | null
  onOpenChange: (open: boolean) => void
  onBookRtoTest: (record: LicenceRecord, isRetest?: boolean) => void
}

const ALLOWED_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]
const MAX_SIZE_BYTES = 5 * 1024 * 1024

export function LicenceDetailDialog({
  record,
  onOpenChange,
  onBookRtoTest,
}: LicenceDetailDialogProps) {
  const updateLicence = useUpdateLicenceRecord()
  const updateTestStatus = useUpdateRtoTestStatus()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [docMeta, setDocMeta] = useState<
    { fileName: string; fileSize: number } | null | undefined
  >(undefined)
  const [docError, setDocError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LicenceUpdateValues>({
    resolver: zodResolver(licenceUpdateSchema),
    defaultValues: {
      licenceNumber: '',
      issueDate: '',
      documentVerification: 'pending',
    },
  })

  const watchedIssueDate = useWatch({ control, name: 'issueDate' })

  useEffect(() => {
    if (!record) return
    reset({
      licenceNumber: record.licenceNumber,
      issueDate: record.issueDate,
      documentVerification: record.documentVerification,
    })
  }, [record, reset])

  if (!record) return null

  const eligibility = evaluateLicenceEligibility(record)
  const previewExpiry = record.isPermanent
    ? record.expiryDate
    : watchedIssueDate
      ? addSixMonths(watchedIssueDate)
      : '—'

  const currentDocName =
    docMeta === null ? undefined : docMeta?.fileName ?? record.documentName
  const currentDocSize =
    docMeta === null ? undefined : docMeta?.fileSize ?? record.documentSize

  const handleFileChange = (file?: File) => {
    if (!file) return
    if (!ALLOWED_TYPES.includes(file.type)) {
      setDocError('Invalid file type. Upload PDF, JPG, PNG, or WebP.')
      return
    }
    if (file.size > MAX_SIZE_BYTES) {
      setDocError('File exceeds 5 MB limit.')
      return
    }
    setDocError(null)
    setDocMeta({ fileName: file.name, fileSize: file.size })
  }

  const onSubmit = async (values: LicenceUpdateValues) => {
    await updateLicence.mutateAsync({
      licenceId: record.id,
      values,
      documentMeta: docMeta,
    })
    onOpenChange(false)
  }

  const earliestEligibleDate = (() => {
    if (!record.issueDate) return null
    const d = new Date(`${record.issueDate}T00:00:00`)
    d.setDate(d.getDate() + 30)
    return d.toISOString().split('T')[0]
  })()

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setDocMeta(undefined)
      setDocError(null)
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={Boolean(record)} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>{record.learnerName}</DialogTitle>
            <Badge variant="outline">{record.learnerId}</Badge>
            <Badge variant="secondary" className="capitalize">
              {record.vehiclePreference}
            </Badge>
          </div>
          <DialogDescription>
            Manage learner licence details, 6-month validity, document
            verification, and RTO test history.
          </DialogDescription>
        </DialogHeader>

        {/* Eligibility & Validity Banner */}
        <div className="rounded-lg border bg-muted/40 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              {eligibility.isExpired ? (
                <>
                  <AlertTriangle className="size-4 text-destructive" />
                  <span className="text-destructive">
                    Learner Licence Expired ({record.expiryDate})
                  </span>
                </>
              ) : eligibility.state === 'waiting_30_days' ? (
                <>
                  <ShieldAlert className="size-4 text-status-warning-foreground" />
                  <span>
                    Eligible for RTO test in{' '}
                    <strong className="tabular-nums">
                      {eligibility.remainingWaitingDays} days
                    </strong>
                    {earliestEligibleDate
                      ? ` · Earliest date: ${earliestEligibleDate}`
                      : ''}
                  </span>
                </>
              ) : eligibility.state === 'eligible' ? (
                <>
                  <FileCheck2 className="size-4 text-emerald-600" />
                  <span>
                    Eligible for RTO Driving Test ({eligibility.daysSinceIssue}{' '}
                    days since issue)
                  </span>
                </>
              ) : eligibility.state === 'permanent' ? (
                <span>Permanent Driving Licence Active</span>
              ) : (
                <span>Awaiting Learner Licence issuance</span>
              )}
            </div>

            <Button
              type="button"
              size="sm"
              disabled={!eligibility.isEligibleForTest}
              onClick={() => onBookRtoTest(record, false)}
            >
              <CalendarPlus className="size-3.5" />
              Book RTO Test
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Note: Eligibility and 6-month validity are calculated for office
            guidance; the backend enforces final RTO rules.
          </p>
        </div>

        {/* Licence Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lic-number">Learner Licence Number</Label>
              <Input
                id="lic-number"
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
              <Label htmlFor="lic-issue">Issue Date</Label>
              <Input
                id="lic-issue"
                type="date"
                aria-invalid={Boolean(errors.issueDate)}
                {...register('issueDate')}
              />
              {errors.issueDate && (
                <p className="text-xs text-destructive">
                  {errors.issueDate.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Computed Expiry Date (6 Months)</Label>
              <Input value={previewExpiry} readOnly className="bg-muted/50" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lic-verify">Document Verification Status</Label>
              <Select id="lic-verify" {...register('documentVerification')}>
                <option value="pending">Pending Verification</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
              </Select>
            </div>
          </div>

          {/* Licence Document Upload */}
          <div className="rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Learner Licence Document</p>
                <p className="text-xs text-muted-foreground">
                  PDF, JPG, PNG, or WebP (max 5 MB)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="size-3.5" />
                  {currentDocName ? 'Replace' : 'Upload'}
                </Button>
                {currentDocName && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8 text-destructive hover:text-destructive"
                    onClick={() => {
                      setDocMeta(null)
                      if (fileInputRef.current) fileInputRef.current.value = ''
                    }}
                    aria-label="Remove licence document"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            </div>
            {currentDocName && (
              <p className="mt-2 truncate rounded bg-muted/60 px-2.5 py-1 text-xs">
                {currentDocName}
                {currentDocSize
                  ? ` (${(currentDocSize / 1024).toFixed(1)} KB)`
                  : ''}
              </p>
            )}
            {docError && (
              <p className="mt-1.5 text-xs text-destructive">{docError}</p>
            )}
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting || updateLicence.isPending}
            >
              {updateLicence.isPending ? 'Saving...' : 'Save Licence Details'}
            </Button>
          </div>
        </form>

        <Separator />

        {/* RTO Test History */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold">RTO Test History</h4>
            <Badge variant="outline">
              {record.rtoTests.length} attempt(s)
            </Badge>
          </div>

          {record.rtoTests.length === 0 ? (
            <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
              No RTO driving tests booked yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {record.rtoTests.map((test) => (
                <div
                  key={test.id}
                  className="flex flex-col gap-2 rounded-lg border p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        Attempt #{test.attemptNumber}
                      </span>
                      <span>{test.testDate}</span>
                      <Badge variant="outline">{test.timeSlot}</Badge>
                      <Badge
                        variant={
                          test.status === 'passed'
                            ? 'success'
                            : test.status === 'failed'
                              ? 'destructive'
                              : 'warning'
                        }
                        className="capitalize"
                      >
                        {test.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {test.rtoLocation} · Ref: {test.bookingReference}
                    </p>
                    {test.remarks && (
                      <p className="text-foreground/90">{test.remarks}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Select
                      value={test.status}
                      aria-label={`Update status for test ${test.id}`}
                      className="h-7 w-28 text-xs"
                      onChange={(e) =>
                        updateTestStatus.mutate({
                          licenceId: record.id,
                          testId: test.id,
                          status: e.target.value as RtoTestStatus,
                        })
                      }
                    >
                      <option value="pending">Pending</option>
                      <option value="passed">Passed</option>
                      <option value="failed">Failed</option>
                    </Select>
                    {test.status === 'failed' && eligibility.isEligibleForTest && (
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="ghost" asChild>
                          <Link to="/office/schedule">Add Lessons</Link>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onBookRtoTest(record, true)}
                        >
                          Schedule Retest
                        </Button>
                      </div>
                    )}
                    {test.status === 'passed' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="success">Review Requested</Badge>
                        <Button size="sm" variant="outline" asChild>
                          <Link to="/office/enrollments">
                            Offer Highway Course
                          </Link>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


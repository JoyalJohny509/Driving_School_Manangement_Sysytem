import { Link } from 'react-router-dom'
import { FileCheck2, MapPin, PenTool } from 'lucide-react'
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
import { Select } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import type { Enrollment, EnrollmentStatus } from '../enrollmentTypes'
import { useUpdateEnrollmentStatus } from '../hooks/useOfficeQueries'
import { EnrollmentStatusBadge } from './StatusBadges'

interface EnrollmentDetailDialogProps {
  enrollment: Enrollment | null
  onOpenChange: (open: boolean) => void
}

export function EnrollmentDetailDialog({
  enrollment,
  onOpenChange,
}: EnrollmentDetailDialogProps) {
  const updateStatus = useUpdateEnrollmentStatus()

  if (!enrollment) return null

  return (
    <Dialog open={Boolean(enrollment)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>Enrollment {enrollment.id}</DialogTitle>
            <EnrollmentStatusBadge status={enrollment.status} />
          </div>
          <DialogDescription>
            Enrolled on {enrollment.enrollmentDate} · {enrollment.courseName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 text-sm">
          {/* Learner & Course Summary */}
          <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Learner
              </p>
              <Link
                to={`/office/learners/${enrollment.learnerId}`}
                className="text-base font-semibold hover:text-primary hover:underline"
              >
                {enrollment.learnerName}
              </Link>
              <p className="text-xs text-muted-foreground">
                {enrollment.learnerPhone} · ID: {enrollment.learnerId}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Course &amp; Pickup
              </p>
              <p className="font-medium">{enrollment.courseName}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="size-3.5" />
                {enrollment.pickupLocation} ({enrollment.preferredTime})
              </p>
            </div>
          </div>

          {/* Fee Breakdown */}
          <div className="rounded-lg border p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold">Fee &amp; Payment Breakdown</h4>
              <Badge variant="outline" className="uppercase">
                {enrollment.paymentMode.replace('_', ' ')}
              </Badge>
            </div>
            <div className="grid gap-1.5 text-xs sm:grid-cols-2 sm:gap-x-6">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Course Base Fee</span>
                <span>₹{enrollment.baseFee.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Registration Fee</span>
                <span>
                  ₹{enrollment.registrationFee.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span>- ₹{enrollment.discount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Total Fee</span>
                <span>₹{enrollment.totalFee.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Paid Amount</span>
                <span>₹{enrollment.paidAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-semibold text-amber-700 dark:text-amber-400">
                <span>Balance Due</span>
                <span>₹{enrollment.balance.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Uploaded Documents */}
          <div className="space-y-2">
            <h4 className="font-semibold">Submitted Documents</h4>
            {enrollment.documents.length === 0 ? (
              <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                No documents uploaded yet.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {enrollment.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{doc.label}</p>
                      <p className="truncate text-muted-foreground">
                        {doc.fileName}
                      </p>
                    </div>
                    <Badge
                      variant={
                        doc.status === 'verified' ? 'success' : 'secondary'
                      }
                      className="gap-1 capitalize"
                    >
                      <FileCheck2 className="size-3" />
                      {doc.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Digital Signature */}
          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 font-semibold">
              <PenTool className="size-4" />
              Digital Signature
            </h4>
            {enrollment.signatureDataUrl ? (
              <div className="rounded-lg border bg-muted/30 p-3">
                <img
                  src={enrollment.signatureDataUrl}
                  alt={`Signature of ${enrollment.learnerName}`}
                  className="h-20 rounded border bg-white px-4 py-1 object-contain"
                />
                {enrollment.signedAt && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Signed at: {new Date(enrollment.signedAt).toLocaleString()}
                  </p>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                Learner has not signed this enrollment yet.
              </p>
            )}
          </div>

          <Separator />

          {/* Status Control */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-muted-foreground">
              Update Enrollment Status
            </span>
            <Select
              value={enrollment.status}
              className="w-48"
              onChange={(e) =>
                updateStatus.mutate({
                  enrollmentId: enrollment.id,
                  status: e.target.value as EnrollmentStatus,
                })
              }
            >
              <option value="draft">Draft</option>
              <option value="pending_documents">Pending Documents</option>
              <option value="pending_payment">Pending Payment</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


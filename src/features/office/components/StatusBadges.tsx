import { Badge } from '@/components/ui/badge'
import type { EnrollmentStatus } from '../enrollmentTypes'
import type {
  EnquiryLicenceStatus,
  EnquirySource,
  EnquiryStatus,
  LearnerLicenceStatus,
  LearnerStatus,
} from '../types'

const ENQUIRY_STATUS_MAP: Record<
  EnquiryStatus,
  { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive' }
> = {
  new: { label: 'New', variant: 'default' },
  contacted: { label: 'Contacted', variant: 'secondary' },
  trial: { label: 'Trial', variant: 'warning' },
  converted: { label: 'Converted', variant: 'success' },
  lost: { label: 'Lost', variant: 'destructive' },
}

export function EnquiryStatusBadge({ status }: { status: EnquiryStatus }) {
  const meta = ENQUIRY_STATUS_MAP[status]
  return <Badge variant={meta.variant}>{meta.label}</Badge>
}

const SOURCE_LABELS: Record<EnquirySource, string> = {
  'walk-in': 'Walk-in',
  phone: 'Phone',
  whatsapp: 'WhatsApp',
}

export function EnquirySourceBadge({ source }: { source: EnquirySource }) {
  return <Badge variant="outline">{SOURCE_LABELS[source]}</Badge>
}

const LICENCE_LABELS: Record<EnquiryLicenceStatus | LearnerLicenceStatus, string> = {
  none: 'No Licence',
  applied: 'Applied',
  learners_permit: "Learner's Permit",
  expired: 'Expired',
  permanent: 'Permanent DL',
}

export function LicenceStatusBadge({
  status,
}: {
  status: EnquiryLicenceStatus | LearnerLicenceStatus
}) {
  const variant =
    status === 'permanent' || status === 'learners_permit'
      ? 'success'
      : status === 'applied'
        ? 'warning'
        : status === 'expired'
          ? 'destructive'
          : 'secondary'

  return <Badge variant={variant}>{LICENCE_LABELS[status]}</Badge>
}

const LEARNER_STATUS_MAP: Record<
  LearnerStatus,
  { label: string; variant: 'success' | 'secondary' | 'warning' }
> = {
  active: { label: 'Active', variant: 'success' },
  completed: { label: 'Completed', variant: 'secondary' },
  paused: { label: 'Paused', variant: 'warning' },
}

export function LearnerStatusBadge({ status }: { status: LearnerStatus }) {
  const meta = LEARNER_STATUS_MAP[status]
  return <Badge variant={meta.variant}>{meta.label}</Badge>
}

const ENROLLMENT_STATUS_MAP: Record<
  EnrollmentStatus,
  {
    label: string
    variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline'
  }
> = {
  draft: { label: 'Draft', variant: 'outline' },
  pending_documents: { label: 'Pending Documents', variant: 'warning' },
  pending_payment: { label: 'Pending Payment', variant: 'warning' },
  active: { label: 'Active', variant: 'success' },
  completed: { label: 'Completed', variant: 'secondary' },
  cancelled: { label: 'Cancelled', variant: 'destructive' },
}

export function EnrollmentStatusBadge({ status }: { status: EnrollmentStatus }) {
  const meta = ENROLLMENT_STATUS_MAP[status]
  return <Badge variant={meta.variant}>{meta.label}</Badge>
}


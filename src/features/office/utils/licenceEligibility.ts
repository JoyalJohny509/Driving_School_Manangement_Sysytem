import type {
  LicenceEligibilityInfo,
  LicenceRecord,
} from '../licenceTypes'

const MS_PER_DAY = 1000 * 60 * 60 * 24

function parseIsoDate(dateStr: string): Date | null {
  if (!dateStr) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}

export function addSixMonths(issueDateStr: string): string {
  const date = parseIsoDate(issueDateStr)
  if (!date) return ''
  const next = new Date(date)
  next.setMonth(next.getMonth() + 6)
  const y = next.getFullYear()
  const m = String(next.getMonth() + 1).padStart(2, '0')
  const d = String(next.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Computes driving test eligibility (30-day waiting period) and
 * 6-month learner licence validity purely for frontend display.
 * Backend must enforce final eligibility and licence validity.
 */
export function evaluateLicenceEligibility(
  record: LicenceRecord,
  referenceDate: Date = new Date()
): LicenceEligibilityInfo {
  if (record.isPermanent) {
    return {
      state: 'permanent',
      isValid: true,
      isExpired: false,
      isExpiringSoon: false,
      isEligibleForTest: false,
      daysSinceIssue: null,
      remainingWaitingDays: 0,
      daysUntilExpiry: null,
    }
  }

  const issue = parseIsoDate(record.issueDate)
  if (!issue) {
    return {
      state: 'pending_issue',
      isValid: false,
      isExpired: false,
      isExpiringSoon: false,
      isEligibleForTest: false,
      daysSinceIssue: null,
      remainingWaitingDays: 30,
      daysUntilExpiry: null,
    }
  }

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  )

  const expiry =
    parseIsoDate(record.expiryDate) ??
    parseIsoDate(addSixMonths(record.issueDate))!

  const daysSinceIssue = Math.max(
    0,
    Math.floor((today.getTime() - issue.getTime()) / MS_PER_DAY)
  )
  const daysUntilExpiry = Math.floor(
    (expiry.getTime() - today.getTime()) / MS_PER_DAY
  )

  const isExpired = daysUntilExpiry < 0
  const isExpiringSoon = !isExpired && daysUntilExpiry <= 30
  const remainingWaitingDays = Math.max(0, 30 - daysSinceIssue)
  const isEligibleForTest = !isExpired && daysSinceIssue >= 30

  const state = isExpired
    ? 'expired'
    : isEligibleForTest
      ? 'eligible'
      : 'waiting_30_days'

  return {
    state,
    isValid: !isExpired,
    isExpired,
    isExpiringSoon,
    isEligibleForTest,
    daysSinceIssue,
    remainingWaitingDays,
    daysUntilExpiry,
  }
}

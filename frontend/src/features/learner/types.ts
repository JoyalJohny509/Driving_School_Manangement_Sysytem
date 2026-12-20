import type { Enrollment } from '@/features/office/enrollmentTypes'
import type {
  LicenceEligibilityInfo,
  LicenceRecord,
} from '@/features/office/licenceTypes'
import type { Learner, LearnerLesson } from '@/features/office/types'
import type { PaymentTransaction } from '@/features/payments/types'
import type { ScheduledLesson } from '@/features/scheduling/types'

export type TheoryCategory =
  | 'indian_road_signs'
  | 'traffic_rules'
  | 'road_safety'
  | 'driving_signals'
  | 'general_knowledge'
  | 'road_signs'
  | 'right_of_way'
  | 'safety'
  | 'penalties'

export const DEFAULT_PASSING_PERCENT = 80
export const TEST_DURATION_SECONDS = 10 * 60

export const THEORY_CATEGORY_LABELS: Record<string, string> = {
  indian_road_signs: 'Road Signs',
  road_signs: 'Road Signs',
  traffic_rules: 'Traffic Rules',
  road_safety: 'Road Safety',
  safety: 'Road Safety',
  driving_signals: 'Driving Signals',
  general_knowledge: 'General Knowledge',
  right_of_way: 'Right of Way',
  penalties: 'Penalties',
}

export interface PracticeQuestion {
  id: string
  category: TheoryCategory
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface PracticeTestAttempt {
  id: string
  learnerId: string
  submittedAt: string
  totalQuestions: number
  correctCount: number
  incorrectCount: number
  scorePercent: number
  passingPercent: number
  passed: boolean
  durationSecondsUsed: number
  answers: Record<string, number>
}

export interface LearnerAnnouncement {
  id: string
  title: string
  message: string
  author: string
  createdAt: string
}

export interface LearnerSkillArea {
  area:
    | 'Vehicle control'
    | 'Parking'
    | 'Road awareness'
    | 'Traffic rules'
    | 'Driving confidence'
  score: number // out of 5
  tip: string
}

export interface LearnerDashboardData {
  learner: Learner
  upcomingLessons: ScheduledLesson[]
  completedLessons: LearnerLesson[]
  licence: LicenceRecord | null
  eligibility: LicenceEligibilityInfo | null
  enrollment: Enrollment | null
  payments: PaymentTransaction[]
  recentAttempts: PracticeTestAttempt[]
  announcements: LearnerAnnouncement[]
  skillAreas: LearnerSkillArea[]
}

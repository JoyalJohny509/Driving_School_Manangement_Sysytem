import { officeApi } from '@/features/office/api/officeApi'
import { evaluateLicenceEligibility } from '@/features/office/utils/licenceEligibility'
import { paymentsApi } from '@/features/payments/api/paymentsApi'
import { schedulingApi } from '@/features/scheduling/api/schedulingApi'
import { apiClient, USE_MOCK_API } from '@/lib/api/client'
import {
  ACTIVE_LEARNER_ID,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_TEST_ATTEMPTS,
  MOCK_LEARNER_SKILL_AREAS,
  MOCK_THEORY_QUESTIONS,
} from '../data/mockLearnerPortalData'
import type { LearnerProfileUpdateValues } from '../schemas'
import type {
  LearnerAnnouncement,
  LearnerDashboardData,
  LearnerSkillArea,
  PracticeQuestion,
  PracticeTestAttempt,
} from '../types'

let attemptsStore: PracticeTestAttempt[] = [...INITIAL_TEST_ATTEMPTS]
const announcementsStore: LearnerAnnouncement[] = [...INITIAL_ANNOUNCEMENTS]

const delay = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

export const learnerApi = {
  async getDashboardData(): Promise<LearnerDashboardData> {
    if (!USE_MOCK_API) {
      // Coordinate with FastAPI backend; backend enforces learner RBAC
      return apiClient.get<LearnerDashboardData>('/learner/dashboard')
    }
    await delay()

    const [{ learner, lessons }, allScheduled, licences, enrollments, payments] =
      await Promise.all([
        officeApi.getLearnerById(ACTIVE_LEARNER_ID),
        schedulingApi.getLessons(),
        officeApi.getLicences(),
        officeApi.getEnrollments(),
        paymentsApi.getPayments(),
      ])

    const upcomingLessons = allScheduled
      .filter(
        (l) =>
          l.learnerId === ACTIVE_LEARNER_ID &&
          (l.status === 'scheduled' || l.status === 'in_progress')
      )
      .sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
      )

    const completedLessons = lessons.filter((l) => l.status === 'completed')
    const licence =
      licences.find((l) => l.learnerId === ACTIVE_LEARNER_ID) ?? null
    const eligibility = licence ? evaluateLicenceEligibility(licence) : null
    const enrollment =
      enrollments.find((e) => e.learnerId === ACTIVE_LEARNER_ID) ?? null
    const learnerPayments = payments.filter(
      (p) => p.learnerId === ACTIVE_LEARNER_ID
    )

    return {
      learner,
      upcomingLessons,
      completedLessons,
      licence,
      eligibility,
      enrollment,
      payments: learnerPayments,
      recentAttempts: [...attemptsStore],
      announcements: [...announcementsStore],
      skillAreas: [...MOCK_LEARNER_SKILL_AREAS] as LearnerSkillArea[],
    }
  },

  async getPracticeQuestions(): Promise<PracticeQuestion[]> {
    if (!USE_MOCK_API) {
      return apiClient.get<PracticeQuestion[]>('/learner/practice-tests/questions')
    }
    await delay(80)
    return [...MOCK_THEORY_QUESTIONS]
  },

  async getTestAttempts(): Promise<PracticeTestAttempt[]> {
    if (!USE_MOCK_API) {
      return apiClient.get<PracticeTestAttempt[]>('/learner/practice-tests/attempts')
    }
    await delay(80)
    return [...attemptsStore]
  },

  async submitPracticeTest(payload: {
    answers: Record<string, number>
    passingPercent: number
    durationSecondsUsed: number
  }): Promise<PracticeTestAttempt> {
    if (!USE_MOCK_API) {
      // Backend validates final test scoring
      return apiClient.post<PracticeTestAttempt>(
        '/learner/practice-tests/submit',
        payload
      )
    }
    await delay(100)

    const totalQuestions = MOCK_THEORY_QUESTIONS.length
    let correctCount = 0
    for (const q of MOCK_THEORY_QUESTIONS) {
      if (payload.answers[q.id] === q.correctIndex) {
        correctCount += 1
      }
    }
    const incorrectCount = totalQuestions - correctCount
    const scorePercent = Math.round((correctCount / totalQuestions) * 100)
    const passed = scorePercent >= payload.passingPercent

    const attempt: PracticeTestAttempt = {
      id: `ATT-${101 + attemptsStore.length}`,
      learnerId: ACTIVE_LEARNER_ID,
      submittedAt: new Date().toISOString(),
      totalQuestions,
      correctCount,
      incorrectCount,
      scorePercent,
      passingPercent: payload.passingPercent,
      passed,
      durationSecondsUsed: payload.durationSecondsUsed,
      answers: payload.answers,
    }

    attemptsStore = [attempt, ...attemptsStore]
    return attempt
  },

  async updatePermittedProfile(values: LearnerProfileUpdateValues) {
    if (!USE_MOCK_API) {
      return apiClient.patch('/learner/profile', values)
    }
    await delay(100)
    return officeApi.updateLearnerProfile(ACTIVE_LEARNER_ID, values)
  },
}

import { apiClient } from '@/lib/api/client'
import type { LearnerProfileUpdateValues } from '../schemas'
import {
  DEFAULT_PASSING_PERCENT,
  type LearnerDashboardData,
  type PracticeQuestion,
  type PracticeTestAttempt,
  type TheoryCategory,
} from '../types'

interface BackendQuestionItem {
  id: string
  question_text: string
  options: string[]
  category: string
  image_url?: string | null
  correct_option_index?: number
}

interface BackendQuestionListResponse {
  count: number
  items: BackendQuestionItem[]
}

interface BackendAttemptItem {
  id: string
  learner_id: string
  learner_name?: string
  score: number
  total_questions: number
  score_percent: number
  passed_readiness: boolean
  attempted_at: string
}

interface BackendAttemptListResponse {
  count: number
  items: BackendAttemptItem[]
}

function mapQuestion(q: BackendQuestionItem): PracticeQuestion {
  return {
    id: q.id,
    category: (q.category || 'traffic_rules') as TheoryCategory,
    question: q.question_text,
    options: Array.isArray(q.options) ? q.options : [],
    correctIndex: typeof q.correct_option_index === 'number' ? q.correct_option_index : 0,
    explanation: '',
  }
}

function mapAttempt(
  a: BackendAttemptItem,
  options?: { passingPercent?: number; durationSecondsUsed?: number; answers?: Record<string, number> }
): PracticeTestAttempt {
  const total = Math.max(0, Number(a.total_questions || 0))
  const correct = Math.max(0, Number(a.score || 0))
  return {
    id: a.id,
    learnerId: a.learner_id,
    submittedAt: a.attempted_at,
    totalQuestions: total,
    correctCount: correct,
    incorrectCount: Math.max(0, total - correct),
    scorePercent: Math.round(Number(a.score_percent ?? (total > 0 ? (correct / total) * 100 : 0))),
    passingPercent: options?.passingPercent ?? DEFAULT_PASSING_PERCENT,
    passed: Boolean(a.passed_readiness),
    durationSecondsUsed: options?.durationSecondsUsed ?? 0,
    answers: options?.answers ?? {},
  }
}

export const learnerApi = {
  async getDashboardData(): Promise<LearnerDashboardData> {
    return apiClient.get<LearnerDashboardData>('/learner/dashboard')
  },

  async getPracticeQuestions(): Promise<PracticeQuestion[]> {
    const res = await apiClient.get<BackendQuestionListResponse>(
      '/practice-tests/questions?include_answers=true'
    )
    const items = Array.isArray(res?.items) ? res.items : []
    return items.map(mapQuestion)
  },

  async getTestAttempts(learnerId?: string): Promise<PracticeTestAttempt[]> {
    const query = learnerId ? `?learner_id=${encodeURIComponent(learnerId)}` : ''
    const res = await apiClient.get<BackendAttemptListResponse>(
      `/practice-tests/attempts${query}`
    )
    const items = Array.isArray(res?.items) ? res.items : []
    return items.map((item) => mapAttempt(item))
  },

  async submitPracticeTest(payload: {
    learnerId: string
    answers: Record<string, number>
    passingPercent: number
    durationSecondsUsed: number
  }): Promise<PracticeTestAttempt> {
    const res = await apiClient.post<BackendAttemptItem>('/practice-tests/submit', {
      learner_id: payload.learnerId,
      answers: payload.answers,
    })
    return mapAttempt(res, {
      passingPercent: payload.passingPercent,
      durationSecondsUsed: payload.durationSecondsUsed,
      answers: payload.answers,
    })
  },

  async updatePermittedProfile(values: LearnerProfileUpdateValues) {
    const digits = values.phone.replace(/\D/g, '')
    const phone10 = digits.length >= 10 ? digits.slice(-10) : digits
    return apiClient.patch('/learners/me', {
      phone: phone10,
      email: values.email.trim(),
      address: values.address.trim(),
      guardian_phone: values.emergencyContact?.trim() || undefined,
    })
  },
}

import type {
  LearnerProgress3DData,
  LicenceStage,
} from '@/components/three/LearnerProgress3D'
import type { LicenceRecord } from '../licenceTypes'
import type { Learner } from '../types'
import { evaluateLicenceEligibility } from './licenceEligibility'

function mapLicenceStage(
  learner: Learner,
  licence?: LicenceRecord | null
): LicenceStage {
  if (licence) {
    if (licence.isPermanent || licence.rtoTests.some((t) => t.status === 'passed')) {
      return 'passed'
    }
    if (licence.rtoTests.some((t) => t.status === 'failed')) {
      return 'failed'
    }
    if (licence.rtoTests.some((t) => t.status === 'pending')) {
      return 'test_booked'
    }
    const elig = evaluateLicenceEligibility(licence)
    if (elig.state === 'waiting_30_days') return 'waiting_30_days'
    if (elig.state === 'eligible') return 'll_issued'
    return 'll_applied'
  }

  if (learner.licenceStatus === 'permanent') return 'passed'
  if (learner.licenceStatus === 'learners_permit') return 'waiting_30_days'
  if (learner.licenceStatus === 'applied') return 'll_applied'
  return 'docs_collected'
}

export function buildLearnerProgress3DData(
  learner: Learner,
  licence?: LicenceRecord | null
): LearnerProgress3DData {
  const isScooter = learner.vehiclePreference === 'two-wheeler'
  const stage = mapLicenceStage(learner, licence)
  const elig = licence ? evaluateLicenceEligibility(licence) : null

  const findScore = (keywords: string[]): number | null => {
    const match = learner.skills.find((s) => {
      const lower = s.skill.toLowerCase()
      return keywords.some((kw) => lower.includes(kw))
    })
    return match && match.score > 0 ? match.score : null
  }

  const skillScores: Record<string, number | null> = isScooter
    ? {
        Balance: findScore(['steering', 'balance']),
        Braking: findScore(['clutch', 'brake', 'braking']),
        'Figure-8': findScore(['parking', 'figure', 'reverse']),
        'Road Signs': findScore(['traffic', 'sign', 'mirror']),
      }
    : {
        Steering: findScore(['steering', 'control']),
        'Clutch & Brake': findScore(['clutch', 'brake', 'mirror']),
        'Hill Start': findScore(['hill', 'incline']),
        'Reverse Parking': findScore(['parking', 'reverse']),
      }

  const skillNotes: Record<string, string> = isScooter
    ? {
        Balance: 'Steady throttle control on slow turns.',
        Braking: 'Use both levers evenly before corners.',
        'Figure-8': 'Practise wide entry before center cross.',
        'Road Signs': 'Good awareness of mandatory & stop signs.',
      }
    : {
        Steering: 'Smooth wheel control and lane alignment.',
        'Clutch & Brake': 'Check mirrors before shifting down.',
        'Hill Start': 'Hold bite point cleanly to avoid rollback.',
        'Reverse Parking': 'Track left mirror when straightening into bay.',
      }

  return {
    vehicleKind: isScooter ? 'scooter' : 'car',
    totalLessons: Math.max(1, learner.totalLessons),
    lessonsRemaining: Math.max(0, learner.totalLessons - learner.completedLessons),
    skillScores,
    skillNotes,
    theoryTestPassed:
      learner.completedLessons >= 6 ||
      stage === 'll_issued' ||
      stage === 'test_booked' ||
      stage === 'passed',
    licenceStage: stage,
    testVehicleReg: isScooter ? 'KA-05-DS-1108' : 'KA-03-DS-4410',
    daysUntilEligible: elig ? elig.remainingWaitingDays : stage === 'waiting_30_days' ? 12 : 0,
  }
}


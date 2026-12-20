import type {
  LearnerAnnouncement,
  LearnerSkillArea,
  PracticeQuestion,
  PracticeTestAttempt,
} from '../types'

export const ACTIVE_LEARNER_ID = 'LRN-2001'

export const DEFAULT_PASSING_PERCENT = 70
export const TEST_DURATION_SECONDS = 600 // 10 minutes

export const THEORY_CATEGORY_LABELS: Record<string, string> = {
  indian_road_signs: 'Indian Road Signs',
  road_signs: 'Road Signs',
  traffic_rules: 'Traffic Rules & Regulations',
  road_safety: 'Road Safety',
  safety: 'Road Safety',
  driving_signals: 'Driving Signals',
  general_knowledge: 'General Driving Knowledge',
  right_of_way: 'Right of Way',
  penalties: 'Penalties',
}

export const MOCK_THEORY_QUESTIONS: PracticeQuestion[] = [
  {
    id: 'Q-01',
    category: 'indian_road_signs',
    question:
      'What does an octagonal red road sign with white border and "STOP" written on it indicate?',
    options: [
      'Slow down and proceed if clear',
      'Mandatory complete stop before the stop line',
      'No parking zone ahead',
      'One-way street',
    ],
    correctIndex: 1,
    explanation:
      'Under Indian Motor Vehicles regulations, an octagonal red sign is a mandatory STOP sign requiring a complete halt before entering the intersection.',
  },
  {
    id: 'Q-02',
    category: 'indian_road_signs',
    question:
      'A triangular sign with a red border showing a pedestrian crossing symbol warns you of:',
    options: [
      'Pedestrian crossing ahead; slow down and yield',
      'Pedestrians prohibited on this road',
      'School zone closed',
      'Footpath under construction',
    ],
    correctIndex: 0,
    explanation:
      'Triangular signs with red borders are cautionary/warning signs. This warns drivers of a zebra crossing ahead.',
  },
  {
    id: 'Q-03',
    category: 'traffic_rules',
    question:
      'When an emergency vehicle (ambulance or fire engine) approaches with sirens and flashing lights, you must:',
    options: [
      'Maintain your lane and speed',
      'Pull over safely to the left and give way immediately',
      'Speed up to stay ahead of it',
      'Flash your headlights to acknowledge',
    ],
    correctIndex: 1,
    explanation:
      'Under Section 194E of the Motor Vehicles Act, drivers must immediately yield the right of way by moving to the side of the road.',
  },
  {
    id: 'Q-04',
    category: 'traffic_rules',
    question:
      'What is the maximum validity period of a Learner’s Licence (LL) in India from the date of issue?',
    options: ['3 months', '6 months', '1 year', '2 years'],
    correctIndex: 1,
    explanation:
      'A Learner’s Licence is valid for 6 months, and you can apply for a Permanent Driving Licence after completing 30 days.',
  },
  {
    id: 'Q-05',
    category: 'road_safety',
    question:
      'What is the safest following distance rule in normal dry daytime driving conditions?',
    options: [
      '1-second rule',
      'At least a 2-to-3 second gap behind the vehicle ahead',
      'Half a car length',
      'Follow as closely as possible in city traffic',
    ],
    correctIndex: 1,
    explanation:
      'Maintaining a 2–3 second gap gives enough reaction and braking distance if the vehicle ahead stops suddenly.',
  },
  {
    id: 'Q-06',
    category: 'road_safety',
    question:
      'Before opening your car door on the roadside after parking, what should you do?',
    options: [
      'Open the door quickly and step out',
      'Check mirrors and blind spot for approaching cyclists/vehicles',
      'Honk twice before opening',
      'Turn on hazard lights only',
    ],
    correctIndex: 1,
    explanation:
      'Checking mirrors and blind spots (the Dutch Reach technique) prevents dooring accidents with two-wheelers and oncoming traffic.',
  },
  {
    id: 'Q-07',
    category: 'driving_signals',
    question:
      'If a driver extends their right arm straight out horizontally with palm facing forward, what does it mean?',
    options: [
      'Turning right',
      'Slowing down',
      'Overtaking allowed',
      'Stopping',
    ],
    correctIndex: 0,
    explanation:
      'Extending the right arm horizontally indicates an intention to turn right or move to the right lane.',
  },
  {
    id: 'Q-08',
    category: 'driving_signals',
    question:
      'When should you use hazard warning lights (all four indicators flashing)?',
    options: [
      'When driving fast in heavy rain',
      'When your vehicle is stationary due to breakdown or emergency hazard',
      'When overtaking on a highway',
      'When parking in a no-parking zone',
    ],
    correctIndex: 1,
    explanation:
      'Hazard lights are meant to warn other road users when your vehicle is stationary or creating a temporary obstruction.',
  },
  {
    id: 'Q-09',
    category: 'general_knowledge',
    question:
      'Which documents are mandatory to carry while driving a motor vehicle in India (physical or DigiLocker/mParivahan)?',
    options: [
      'Only Driving Licence',
      'Driving Licence, Registration Certificate (RC), Insurance, and PUC',
      'Only RC and Insurance',
      'Aadhaar card and PAN card',
    ],
    correctIndex: 1,
    explanation:
      'Drivers must carry a valid DL, RC, active Motor Insurance, and Pollution Under Control (PUC) certificate.',
  },
  {
    id: 'Q-10',
    category: 'general_knowledge',
    question:
      'On a steep uphill slope in a manual car, what helps prevent rolling backward when starting from a stop?',
    options: [
      'Releasing the clutch completely before pressing accelerator',
      'Using the handbrake / hill-hold technique with clutch bite point',
      'Shifting directly to 3rd gear',
      'Turning off the engine briefly',
    ],
    correctIndex: 1,
    explanation:
      'Engaging the handbrake, finding the clutch bite point with gentle throttle, and smoothly releasing the handbrake prevents rollback.',
  },
]

export const INITIAL_TEST_ATTEMPTS: PracticeTestAttempt[] = [
  {
    id: 'ATT-101',
    learnerId: ACTIVE_LEARNER_ID,
    submittedAt: '2026-12-16T10:15:00Z',
    totalQuestions: 10,
    correctCount: 6,
    incorrectCount: 4,
    scorePercent: 60,
    passingPercent: 70,
    passed: false,
    durationSecondsUsed: 412,
    answers: {},
  },
  {
    id: 'ATT-102',
    learnerId: ACTIVE_LEARNER_ID,
    submittedAt: '2026-12-18T16:40:00Z',
    totalQuestions: 10,
    correctCount: 8,
    incorrectCount: 2,
    scorePercent: 80,
    passingPercent: 70,
    passed: true,
    durationSecondsUsed: 358,
    answers: {},
  },
]

export const INITIAL_ANNOUNCEMENTS: LearnerAnnouncement[] = [
  {
    id: 'ANN-01',
    title: 'Weekend Highway Confidence Slot Open',
    message:
      'Morning 06:30 AM highway merging slots are open for learners with 10+ completed lessons.',
    author: 'Vikram Singh (Senior Instructor)',
    createdAt: '2026-12-18T09:00:00Z',
  },
  {
    id: 'ANN-02',
    title: 'RTO Track Practice Reminder',
    message:
      'Carry your original Learner’s Licence and Aadhaar card when reporting for RTO mock evaluations.',
    author: 'DriveFlow Office Desk',
    createdAt: '2026-12-17T14:30:00Z',
  },
]

export const MOCK_LEARNER_SKILL_AREAS: LearnerSkillArea[] = [
  {
    area: 'Vehicle control',
    score: 4.5,
    tip: 'Great clutch-brake coordination in slow-moving traffic.',
  },
  {
    area: 'Parking',
    score: 3.3,
    tip: 'Practice reverse parallel parking reference points and kerb alignment.',
  },
  {
    area: 'Road awareness',
    score: 4.1,
    tip: 'Consistent mirror checks; keep scanning blind spots before lane changes.',
  },
  {
    area: 'Traffic rules',
    score: 4.3,
    tip: 'Good adherence to stop lines, signals, and right-of-way rules.',
  },
  {
    area: 'Driving confidence',
    score: 3.6,
    tip: 'Build confidence during 60 km/h highway merging and overtaking.',
  },
]


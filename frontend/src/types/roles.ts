export type UserRole = 'office' | 'learner' | 'parent' | 'instructor' | 'owner'

export interface DemoUser {
  id: string
  name: string
  email: string
  phone?: string | null
  role: UserRole
  roles?: UserRole[]
  isAdmin?: boolean
  avatarInitials: string
  subtitle: string
  instructorId?: string | null
  learnerId?: string | null
  progressCode?: string | null
  shiftStart?: string | null
  shiftEnd?: string | null
}

export const ROLE_CONFIG: Record<
  UserRole,
  {
    label: string
    basePath: string
    description: string
    user: DemoUser
  }
> = {
  office: {
    label: 'Office',
    basePath: '/office',
    description: 'Enquiries, learners, courses, schedule, payments & RTO',
    user: {
      id: 'usr-office-1',
      name: 'Sunita Nair',
      email: 'office@school.local',
      role: 'office',
      roles: ['office'],
      isAdmin: false,
      avatarInitials: 'SN',
      subtitle: 'Front Desk & Operations',
    },
  },
  instructor: {
    label: 'Instructor',
    basePath: '/instructor',
    description: "Today's shift, pickups, skill ratings & offline notes",
    user: {
      id: 'usr-instructor-1',
      name: 'Vikram Sharma',
      email: 'instructor1@school.local',
      role: 'instructor',
      roles: ['instructor'],
      isAdmin: false,
      avatarInitials: 'VS',
      subtitle: 'Senior Driving Instructor',
    },
  },
  learner: {
    label: 'Learner',
    basePath: '/learner',
    description: 'Progress, test-day car, road-signs quiz & share link',
    user: {
      id: 'usr-learner-1',
      name: 'Aarav Patel',
      email: 'learner1@school.local',
      role: 'learner',
      roles: ['learner'],
      isAdmin: false,
      avatarInitials: 'AP',
      subtitle: 'Car Learner (20 × 45m)',
    },
  },
  // Kept strictly for backwards-compatibility with legacy navigation types;
  // parents use loginless /track or /progress/shared/:token.
  parent: {
    label: 'Parent Tracking',
    basePath: '/track',
    description: 'Track progress without logging in via progress code',
    user: {
      id: 'public-parent',
      name: 'Guardian',
      email: '',
      role: 'parent',
      roles: [],
      isAdmin: false,
      avatarInitials: 'G',
      subtitle: 'Loginless Progress View',
    },
  },
  owner: {
    label: 'Owner',
    basePath: '/owner',
    description: 'Revenue by course, fleet costs, pass rate & users',
    user: {
      id: 'usr-owner-1',
      name: 'Rajendra Kulkarni',
      email: 'owner@school.local',
      role: 'owner',
      roles: ['owner'],
      isAdmin: true,
      avatarInitials: 'RK',
      subtitle: 'School Director',
    },
  },
}

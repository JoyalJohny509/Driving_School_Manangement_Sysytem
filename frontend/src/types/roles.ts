export type UserRole = 'office' | 'learner' | 'parent' | 'instructor' | 'owner'

export interface DemoUser {
  id: string
  name: string
  email: string
  role: UserRole
  avatarInitials: string
  subtitle: string
  instructorId?: string | null
  learnerId?: string | null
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
      name: 'Priya Nair',
      email: 'office@school.local',
      role: 'office',
      avatarInitials: 'PN',
      subtitle: 'Front Desk & Operations',
    },
  },
  instructor: {
    label: 'Instructor',
    basePath: '/instructor',
    description: "Today's shift, pickups, skill ratings & offline notes",
    user: {
      id: 'usr-instructor-1',
      name: 'Anjali Menon',
      email: 'instructor1@school.local',
      role: 'instructor',
      avatarInitials: 'AM',
      subtitle: 'Senior Driving Instructor',
    },
  },
  learner: {
    label: 'Learner',
    basePath: '/learner',
    description: 'Progress, test-day car, road-signs quiz & share link',
    user: {
      id: 'usr-learner-1',
      name: 'Aarav Mehta',
      email: 'learner1@school.local',
      role: 'learner',
      avatarInitials: 'AM',
      subtitle: 'Car Learner (20 × 45m)',
    },
  },
  parent: {
    label: 'Parent',
    basePath: '/parent',
    description: "Read-only view of child's progress, RTO status & GST fees",
    user: {
      id: 'usr-parent-1',
      name: 'Rajesh Mehta',
      email: 'parent1@school.local',
      role: 'parent',
      avatarInitials: 'RM',
      subtitle: 'Guardian of Aarav Mehta',
    },
  },
  owner: {
    label: 'Owner',
    basePath: '/owner',
    description: 'Revenue by course, fleet costs, pass rate & conversion',
    user: {
      id: 'usr-owner-1',
      name: 'Meera Kapoor',
      email: 'owner@school.local',
      role: 'owner',
      avatarInitials: 'MK',
      subtitle: 'School Director',
    },
  },
}

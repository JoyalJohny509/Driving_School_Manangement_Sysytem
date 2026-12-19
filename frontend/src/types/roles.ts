export type UserRole = 'office' | 'learner' | 'parent' | 'instructor' | 'owner'

export interface DemoUser {
  id: string
  name: string
  email: string
  role: UserRole
  avatarInitials: string
  subtitle: string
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
    description: 'Leads, enrollments, licences, payments, fleet & fines',
    user: {
      id: 'usr-office-1',
      name: 'Priya Nair',
      email: 'priya.office@driveflow.local',
      role: 'office',
      avatarInitials: 'PN',
      subtitle: 'Front Desk & Operations',
    },
  },
  learner: {
    label: 'Learner',
    basePath: '/learner',
    description: 'Lesson booking, skill matrix, payments & practice tests',
    user: {
      id: 'usr-learner-1',
      name: 'Aarav Mehta',
      email: 'aarav.mehta@driveflow.local',
      role: 'learner',
      avatarInitials: 'AM',
      subtitle: 'Class B — Automatic',
    },
  },
  parent: {
    label: 'Parent',
    basePath: '/parent',
    description: 'Monitor learner bookings, progress & invoices',
    user: {
      id: 'usr-parent-1',
      name: 'Rajesh Mehta',
      email: 'rajesh.mehta@driveflow.local',
      role: 'parent',
      avatarInitials: 'RM',
      subtitle: 'Guardian of Aarav Mehta',
    },
  },
  instructor: {
    label: 'Instructor',
    basePath: '/instructor',
    description: "Today's schedule, pickups, offline notes & skill ratings",
    user: {
      id: 'usr-instructor-1',
      name: 'Vikram Singh',
      email: 'vikram.instructor@driveflow.local',
      role: 'instructor',
      avatarInitials: 'VS',
      subtitle: 'Senior Driving Instructor',
    },
  },
  owner: {
    label: 'Owner',
    basePath: '/owner',
    description: 'Revenue analytics, fleet expenses & pass-rate KPIs',
    user: {
      id: 'usr-owner-1',
      name: 'Meera Kapoor',
      email: 'meera.owner@driveflow.local',
      role: 'owner',
      avatarInitials: 'MK',
      subtitle: 'School Director',
    },
  },
}


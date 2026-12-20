import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  Car,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  PenTool,
  Receipt,
  TrendingUp,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { UserRole } from '@/types/roles'

export interface NavItem {
  title: string
  path: string
  icon: LucideIcon
  description: string
  badge?: string
}

export const ROLE_NAVIGATION: Record<UserRole, NavItem[]> = {
  office: [
    {
      title: 'Overview',
      path: '/office',
      icon: LayoutDashboard,
      description: 'Daily front-desk operations & quick actions',
    },
    {
      title: 'Enquiries',
      path: '/office/leads',
      icon: UserPlus,
      description: 'Name, phone, source, vehicle, LL status & trial requests',
    },
    {
      title: 'Learners & KYC',
      path: '/office/learners',
      icon: Users,
      description: 'Profiles, guardian contact, documents & share links',
    },
    {
      title: 'Enrollments',
      path: '/office/enrollments',
      icon: PenTool,
      description: '4 FirstGear courses, remaining lessons & test-day car',
    },
    {
      title: 'RTO Licences',
      path: '/office/licences',
      icon: FileCheck2,
      description: 'Stage pipeline, +30-day eligibility & +6-month LL expiry',
    },
    {
      title: 'Instructors',
      path: '/office/instructors',
      icon: UserCheck,
      description: 'Shift timings, gender, vehicle type & hours taught',
    },
    {
      title: 'Scheduling',
      path: '/office/schedule',
      icon: CalendarClock,
      description: '6 AM–8 PM slots with automatic conflict prevention',
    },
    {
      title: 'Payments & GST',
      path: '/office/payments',
      icon: Receipt,
      description: 'School fee + GST split from govt RTO fee & dues',
    },
    {
      title: 'Fleet & Fines',
      path: '/office/vehicles',
      icon: Car,
      description: 'Vehicles, breakdown reassignment & fine driver tracer',
    },
  ],
  instructor: [
    {
      title: "Today's Shift",
      path: '/instructor',
      icon: Calendar,
      description: 'Daily pickups, tap-the-car skill ratings & offline notes',
      badge: 'Offline',
    },
  ],
  learner: [
    {
      title: 'Overview',
      path: '/learner',
      icon: LayoutDashboard,
      description: 'Journey progress, test-day car & share link for parents',
    },
    {
      title: 'Schedule Session',
      path: '/learner/lessons',
      icon: Calendar,
      description: 'Book open IST lesson slots for your enrolled courses',
    },
    {
      title: 'Progress & Skills',
      path: '/learner/progress',
      icon: Award,
      description: 'Skill checklist and instructor handover notes',
    },
    {
      title: 'Practice Tests',
      path: '/learner/practice-tests',
      icon: BookOpen,
      description: 'Road-signs mock tests and readiness scores',
    },
    {
      title: 'Payments & Profile',
      path: '/learner/profile',
      icon: CreditCard,
      description: 'Balance, invoices, documents & guardian phone',
    },
  ],
  parent: [
    {
      title: 'Overview',
      path: '/parent',
      icon: LayoutDashboard,
      description: "Read-only view of your child's progress, RTO status & fees",
    },
  ],
  owner: [
    {
      title: 'Dashboard',
      path: '/owner',
      icon: BarChart3,
      description: 'Today, week, and month KPIs at a glance',
    },
    {
      title: 'Revenue by Course',
      path: '/owner/revenue',
      icon: TrendingUp,
      description: 'Course income and payment mode breakdown',
    },
    {
      title: 'Fleet Costs',
      path: '/owner/expenses',
      icon: Car,
      description: 'Fuel, servicing, and breakdown tracking',
    },
    {
      title: 'Pending Dues',
      path: '/owner/dues',
      icon: FileSpreadsheet,
      description: 'Outstanding learner balances & exports',
    },
    {
      title: 'Pass Rate & Conversion',
      path: '/owner/performance',
      icon: FileText,
      description: 'First-try RTO pass rate and enquiry conversion',
    },
    {
      title: 'Users & Roles',
      path: '/owner/users',
      icon: UserCog,
      description: 'Create staff accounts, assign roles & manage access',
    },
    {
      title: 'Office Workspace',
      path: '/office',
      icon: LayoutDashboard,
      description: 'Switch to front-desk operations (owner bypass)',
    },
    {
      title: 'Scheduling',
      path: '/office/schedule',
      icon: CalendarClock,
      description: '6 AM–8 PM slots with automatic conflict prevention',
    },
    {
      title: 'Fleet & Fines',
      path: '/office/vehicles',
      icon: Car,
      description: 'Vehicles, breakdown reassignment & fine driver tracer',
    },
  ],
}

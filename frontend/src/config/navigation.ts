import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  Car,
  ClipboardCheck,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  LayoutDashboard,
  MapPin,
  PenTool,
  Receipt,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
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
      title: 'Leads & Enquiries',
      path: '/office/leads',
      icon: UserPlus,
      description: 'Capture, follow up, and convert prospective learners',
    },
    {
      title: 'Learners',
      path: '/office/learners',
      icon: Users,
      description: 'Registration, search, profiles, and lesson history',
    },
    {
      title: 'Enrollments & Docs',
      path: '/office/enrollments',
      icon: PenTool,
      description: 'Course enrollment, document upload, and digital signatures',
    },
    {
      title: 'Licence Tracking',
      path: '/office/licences',
      icon: FileCheck2,
      description: 'Learner permits, test dates, and expiry alerts',
    },
    {
      title: 'Instructors',
      path: '/office/instructors',
      icon: UserCheck,
      description: 'Instructor roster, specializations & availability',
    },
    {
      title: 'Scheduling',
      path: '/office/schedule',
      icon: CalendarClock,
      description: 'Lesson calendar, rescheduling & conflict prevention',
    },
    {
      title: 'Payments & Invoices',
      path: '/office/payments',
      icon: Receipt,
      description: 'Fee collection, receipts, and invoice management',
    },
    {
      title: 'Vehicles',
      path: '/office/vehicles',
      icon: Car,
      description: 'Fleet roster, servicing, and instructor assignments',
    },
    {
      title: 'Fines',
      path: '/office/fines',
      icon: AlertTriangle,
      description: 'Traffic violations, vehicle attribution, and settlement',
    },
  ],
  learner: [
    {
      title: 'Overview',
      path: '/learner',
      icon: LayoutDashboard,
      description: 'Remaining lessons, upcoming sessions & quick stats',
    },
    {
      title: 'Lesson Booking',
      path: '/learner/lessons',
      icon: Calendar,
      description: 'Available slots, book, reschedule, and cancel with policy alerts',
    },
    {
      title: 'Progress & Skills',
      path: '/learner/progress',
      icon: Award,
      description: 'Skill matrix and instructor feedback history',
    },
    {
      title: 'Payments & Invoices',
      path: '/learner/payments',
      icon: CreditCard,
      description: 'Payment status, dues, and downloadable invoices',
    },
    {
      title: 'Practice Tests',
      path: '/learner/practice-tests',
      icon: BookOpen,
      description: 'Mock theory tests and score history',
    },
    {
      title: 'My Profile',
      path: '/learner/profile',
      icon: UserCheck,
      description: 'Personal details, documents & payment balance',
    },
  ],
  parent: [
    {
      title: 'Overview',
      path: '/parent',
      icon: LayoutDashboard,
      description: 'Ward summary, remaining lessons & alerts',
    },
    {
      title: 'Lesson Schedule',
      path: '/parent/lessons',
      icon: CalendarClock,
      description: 'Book, reschedule, cancel & late cancellation warnings',
    },
    {
      title: 'Progress & Skills',
      path: '/parent/progress',
      icon: GraduationCap,
      description: 'Track driving skill matrix & practice test scores',
    },
    {
      title: 'Payments & Invoices',
      path: '/parent/payments',
      icon: Wallet,
      description: 'Payment status, receipts, and outstanding invoices',
    },
  ],
  instructor: [
    {
      title: "Today's Schedule",
      path: '/instructor',
      icon: Calendar,
      description: 'Offline-cached daily lesson timeline',
      badge: 'Offline Ready',
    },
    {
      title: 'Pickup Details',
      path: '/instructor/pickups',
      icon: MapPin,
      description: 'Learner pickup locations, contact info & vehicle check',
    },
    {
      title: 'Post-Lesson Notes',
      path: '/instructor/notes',
      icon: ClipboardCheck,
      description: 'Offline-queued lesson notes & skill ratings',
      badge: 'IndexedDB',
    },
    {
      title: 'Learner Progress',
      path: '/instructor/learners',
      icon: UserCheck,
      description: 'Review learner skill matrix & readiness for road test',
    },
  ],
  owner: [
    {
      title: 'Executive Dashboard',
      path: '/owner',
      icon: BarChart3,
      description: 'Today, week, and month KPIs at a glance',
    },
    {
      title: 'Revenue & Modes',
      path: '/owner/revenue',
      icon: TrendingUp,
      description: 'Revenue trends and payment mode breakdown',
    },
    {
      title: 'Vehicle Expenses',
      path: '/owner/expenses',
      icon: Car,
      description: 'Fuel, maintenance, insurance, and per-vehicle cost',
    },
    {
      title: 'Outstanding Dues',
      path: '/owner/dues',
      icon: FileSpreadsheet,
      description: 'Pending learner balances and aging report',
    },
    {
      title: 'Conversion & Pass Rate',
      path: '/owner/performance',
      icon: FileText,
      description: 'Enquiry conversion rate and first-attempt pass rate',
    },
    {
      title: 'Operational Reports',
      path: '/owner/reports',
      icon: FileSpreadsheet,
      description: 'Daily lessons, enrollments, payments, fleet & RTO reports',
    },
  ],
}


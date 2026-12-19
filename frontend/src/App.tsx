import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { RoleGuard } from '@/components/auth/RoleGuard'
import { AppShell } from '@/components/layout/AppShell'
import { LoadingState } from '@/components/shared/StateViews'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RoleProvider, useRole } from '@/context/RoleContext'
import { queryClient } from '@/lib/query-client'
import { ROLE_CONFIG } from '@/types/roles'

const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage }))
)
const SignupPage = lazy(() =>
  import('@/pages/SignupPage').then((m) => ({ default: m.SignupPage }))
)
const TrackProgressPage = lazy(() =>
  import('@/pages/TrackProgressPage').then((m) => ({ default: m.TrackProgressPage }))
)
const SharedProgressTokenPage = lazy(() =>
  import('@/pages/SharedProgressTokenPage').then((m) => ({ default: m.SharedProgressTokenPage }))
)
const UsersRolesPage = lazy(() =>
  import('@/features/admin/pages/UsersRolesPage').then((m) => ({ default: m.UsersRolesPage }))
)
const RoleDashboardPage = lazy(() =>
  import('@/pages/RoleDashboardPage').then((m) => ({
    default: m.RoleDashboardPage,
  }))
)
const SharedProgressPage = lazy(() =>
  import('@/pages/SharedProgressPage').then((m) => ({
    default: m.SharedProgressPage,
  }))
)
const LearnerDashboardPage = lazy(() =>
  import('@/features/learner/pages/LearnerDashboardPage').then((m) => ({
    default: m.LearnerDashboardPage,
  }))
)
const LearnerLessonsPage = lazy(() =>
  import('@/features/learner/pages/LearnerLessonsPage').then((m) => ({
    default: m.LearnerLessonsPage,
  }))
)
const LearnerProgressPage = lazy(() =>
  import('@/features/learner/pages/LearnerProgressPage').then((m) => ({
    default: m.LearnerProgressPage,
  }))
)
const LearnerSelfProfilePage = lazy(() =>
  import('@/features/learner/pages/LearnerSelfProfilePage').then((m) => ({
    default: m.LearnerSelfProfilePage,
  }))
)
const PracticeTestsPage = lazy(() =>
  import('@/features/learner/pages/PracticeTestsPage').then((m) => ({
    default: m.PracticeTestsPage,
  }))
)
const EnquiriesPage = lazy(() =>
  import('@/features/office/pages/EnquiriesPage').then((m) => ({
    default: m.EnquiriesPage,
  }))
)
const EnrollmentsPage = lazy(() =>
  import('@/features/office/pages/EnrollmentsPage').then((m) => ({
    default: m.EnrollmentsPage,
  }))
)
const FinesPage = lazy(() =>
  import('@/features/office/pages/FinesPage').then((m) => ({
    default: m.FinesPage,
  }))
)
const LearnerProfilePage = lazy(() =>
  import('@/features/office/pages/LearnerProfilePage').then((m) => ({
    default: m.LearnerProfilePage,
  }))
)
const LearnersPage = lazy(() =>
  import('@/features/office/pages/LearnersPage').then((m) => ({
    default: m.LearnersPage,
  }))
)
const LicenceManagementPage = lazy(() =>
  import('@/features/office/pages/LicenceManagementPage').then((m) => ({
    default: m.LicenceManagementPage,
  }))
)
const OfficeDashboardPage = lazy(() =>
  import('@/features/office/pages/OfficeDashboardPage').then((m) => ({
    default: m.OfficeDashboardPage,
  }))
)
const OwnerDashboardPage = lazy(() =>
  import('@/features/owner/pages/OwnerDashboardPage').then((m) => ({
    default: m.OwnerDashboardPage,
  }))
)
const OwnerFleetPage = lazy(() =>
  import('@/features/owner/pages/OwnerFleetPage').then((m) => ({
    default: m.OwnerFleetPage,
  }))
)
const OwnerPerformancePage = lazy(() =>
  import('@/features/owner/pages/OwnerPerformancePage').then((m) => ({
    default: m.OwnerPerformancePage,
  }))
)
const OwnerReportsPage = lazy(() =>
  import('@/features/owner/pages/OwnerReportsPage').then((m) => ({
    default: m.OwnerReportsPage,
  }))
)
const OwnerRevenuePage = lazy(() =>
  import('@/features/owner/pages/OwnerRevenuePage').then((m) => ({
    default: m.OwnerRevenuePage,
  }))
)
const PaymentsPage = lazy(() =>
  import('@/features/payments/pages/PaymentsPage').then((m) => ({
    default: m.PaymentsPage,
  }))
)
const InstructorLearnersPage = lazy(() =>
  import('@/features/scheduling/pages/InstructorLearnersPage').then((m) => ({
    default: m.InstructorLearnersPage,
  }))
)
const InstructorNotesPage = lazy(() =>
  import('@/features/scheduling/pages/InstructorNotesPage').then((m) => ({
    default: m.InstructorNotesPage,
  }))
)
const InstructorPickupsPage = lazy(() =>
  import('@/features/scheduling/pages/InstructorPickupsPage').then((m) => ({
    default: m.InstructorPickupsPage,
  }))
)
const InstructorTodaySchedulePage = lazy(() =>
  import('@/features/scheduling/pages/InstructorTodaySchedulePage').then(
    (m) => ({ default: m.InstructorTodaySchedulePage })
  )
)
const InstructorsPage = lazy(() =>
  import('@/features/scheduling/pages/InstructorsPage').then((m) => ({
    default: m.InstructorsPage,
  }))
)
const SchedulingPage = lazy(() =>
  import('@/features/scheduling/pages/SchedulingPage').then((m) => ({
    default: m.SchedulingPage,
  }))
)
const VehiclesPage = lazy(() =>
  import('@/features/scheduling/pages/VehiclesPage').then((m) => ({
    default: m.VehiclesPage,
  }))
)

function HomeRedirect() {
  const { isAuthenticated, role } = useRole()
  return (
    <Navigate
      to={isAuthenticated ? ROLE_CONFIG[role].basePath : '/login'}
      replace
    />
  )
}

function RoleRoutes() {
  return (
    <Suspense fallback={<LoadingState rows={4} />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/track" element={<TrackProgressPage />} />
        <Route path="/progress/shared/:token" element={<SharedProgressTokenPage />} />
        {/* Public read-only guardian progress link */}
        <Route path="/progress/:learnerId" element={<SharedProgressPage />} />

        <Route element={<AppShell />}>
          <Route path="/" element={<HomeRedirect />} />

          {/* Office Role Routes */}
          <Route element={<RoleGuard allowedRoles={['office', 'owner']} />}>
            <Route path="/office" element={<OfficeDashboardPage />} />
            <Route path="/office/leads" element={<EnquiriesPage />} />
            <Route path="/office/learners" element={<LearnersPage />} />
            <Route
              path="/office/learners/:learnerId"
              element={<LearnerProfilePage />}
            />
            <Route path="/office/enrollments" element={<EnrollmentsPage />} />
            <Route path="/office/licences" element={<LicenceManagementPage />} />
            <Route path="/office/instructors" element={<InstructorsPage />} />
            <Route path="/office/vehicles" element={<VehiclesPage />} />
            <Route path="/office/schedule" element={<SchedulingPage />} />
            <Route path="/office/payments" element={<PaymentsPage />} />
            <Route path="/office/fines" element={<FinesPage />} />
          </Route>

          {/* Learner Role Routes */}
          <Route element={<RoleGuard allowedRoles={['learner']} />}>
            <Route path="/learner" element={<LearnerDashboardPage />} />
            <Route path="/learner/lessons" element={<LearnerLessonsPage />} />
            <Route path="/learner/progress" element={<LearnerProgressPage />} />
            <Route
              path="/learner/practice-tests"
              element={<PracticeTestsPage />}
            />
            <Route path="/learner/profile" element={<LearnerSelfProfilePage />} />
            <Route
              path="/learner/payments"
              element={<LearnerSelfProfilePage />}
            />
          </Route>

          {/* Parent Role Route — single focused read-only screen */}
          <Route element={<RoleGuard allowedRoles={['parent']} />}>
            <Route path="/parent" element={<RoleDashboardPage />} />
          </Route>

          {/* Instructor Role Routes */}
          <Route element={<RoleGuard allowedRoles={['instructor']} />}>
            <Route
              path="/instructor"
              element={<InstructorTodaySchedulePage />}
            />
            <Route
              path="/instructor/pickups"
              element={<InstructorPickupsPage />}
            />
            <Route path="/instructor/notes" element={<InstructorNotesPage />} />
            <Route
              path="/instructor/learners"
              element={<InstructorLearnersPage />}
            />
          </Route>

          {/* Owner Role Routes */}
          <Route element={<RoleGuard allowedRoles={['owner']} />}>
            <Route path="/owner" element={<OwnerDashboardPage />} />
            <Route path="/owner/revenue" element={<OwnerRevenuePage />} />
            <Route path="/owner/expenses" element={<OwnerFleetPage />} />
            <Route
              path="/owner/performance"
              element={<OwnerPerformancePage />}
            />
            <Route path="/owner/dues" element={<OwnerReportsPage />} />
            <Route path="/owner/reports" element={<OwnerReportsPage />} />
            <Route path="/owner/users" element={<UsersRolesPage />} />
          </Route>

          <Route path="*" element={<HomeRedirect />} />
        </Route>
      </Routes>
    </Suspense>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <RoleProvider>
            <RoleRoutes />
          </RoleProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  )
}

export default App

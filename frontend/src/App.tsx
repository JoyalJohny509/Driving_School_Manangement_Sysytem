import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from '@/components/layout/AppShell'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RoleProvider, useRole } from '@/context/RoleContext'
import { LearnerDashboardPage } from '@/features/learner/pages/LearnerDashboardPage'
import { LearnerProgressPage } from '@/features/learner/pages/LearnerProgressPage'
import { LearnerSelfProfilePage } from '@/features/learner/pages/LearnerSelfProfilePage'
import { PracticeTestsPage } from '@/features/learner/pages/PracticeTestsPage'
import { EnquiriesPage } from '@/features/office/pages/EnquiriesPage'
import { EnrollmentsPage } from '@/features/office/pages/EnrollmentsPage'
import { LearnerProfilePage } from '@/features/office/pages/LearnerProfilePage'
import { LearnersPage } from '@/features/office/pages/LearnersPage'
import { LicenceManagementPage } from '@/features/office/pages/LicenceManagementPage'
import { OfficeDashboardPage } from '@/features/office/pages/OfficeDashboardPage'
import { OwnerDashboardPage } from '@/features/owner/pages/OwnerDashboardPage'
import { OwnerFleetPage } from '@/features/owner/pages/OwnerFleetPage'
import { OwnerPerformancePage } from '@/features/owner/pages/OwnerPerformancePage'
import { OwnerReportsPage } from '@/features/owner/pages/OwnerReportsPage'
import { OwnerRevenuePage } from '@/features/owner/pages/OwnerRevenuePage'
import { PaymentsPage } from '@/features/payments/pages/PaymentsPage'
import { InstructorTodaySchedulePage } from '@/features/scheduling/pages/InstructorTodaySchedulePage'
import { InstructorsPage } from '@/features/scheduling/pages/InstructorsPage'
import { SchedulingPage } from '@/features/scheduling/pages/SchedulingPage'
import { VehiclesPage } from '@/features/scheduling/pages/VehiclesPage'
import { queryClient } from '@/lib/query-client'
import { LoginPage } from '@/pages/LoginPage'
import { RoleDashboardPage } from '@/pages/RoleDashboardPage'
import { SharedProgressPage } from '@/pages/SharedProgressPage'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useRole()
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

function RoleGuard({
  allowed,
  children,
}: {
  allowed: UserRole[]
  children: React.ReactNode
}) {
  const { role } = useRole()
  if (!allowed.includes(role)) {
    return <Navigate to={ROLE_CONFIG[role].basePath} replace />
  }
  return <>{children}</>
}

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
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {/* Public read-only guardian progress link (replaces standalone Parent role) */}
      <Route path="/progress/:learnerId" element={<SharedProgressPage />} />

      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/" element={<HomeRedirect />} />

        {/* Office Portal */}
        <Route
          path="/office"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <OfficeDashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/leads"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <EnquiriesPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/learners"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <LearnersPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/learners/:learnerId"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <LearnerProfilePage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/enrollments"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <EnrollmentsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/licences"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <LicenceManagementPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/instructors"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <InstructorsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/vehicles"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <VehiclesPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/schedule"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <SchedulingPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office/payments"
          element={
            <RoleGuard allowed={['office', 'owner']}>
              <PaymentsPage />
            </RoleGuard>
          }
        />

        {/* Instructor Portal */}
        <Route
          path="/instructor"
          element={
            <RoleGuard allowed={['instructor']}>
              <InstructorTodaySchedulePage />
            </RoleGuard>
          }
        />

        {/* Learner Portal */}
        <Route
          path="/learner"
          element={
            <RoleGuard allowed={['learner']}>
              <LearnerDashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/learner/progress"
          element={
            <RoleGuard allowed={['learner']}>
              <LearnerProgressPage />
            </RoleGuard>
          }
        />
        <Route
          path="/learner/practice-tests"
          element={
            <RoleGuard allowed={['learner']}>
              <PracticeTestsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/learner/profile"
          element={
            <RoleGuard allowed={['learner']}>
              <LearnerSelfProfilePage />
            </RoleGuard>
          }
        />

        {/* Parent Portal — single focused read-only screen */}
        <Route
          path="/parent"
          element={
            <RoleGuard allowed={['parent']}>
              <RoleDashboardPage />
            </RoleGuard>
          }
        />

        {/* Owner Portal */}
        <Route
          path="/owner"
          element={
            <RoleGuard allowed={['owner']}>
              <OwnerDashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/owner/revenue"
          element={
            <RoleGuard allowed={['owner']}>
              <OwnerRevenuePage />
            </RoleGuard>
          }
        />
        <Route
          path="/owner/expenses"
          element={
            <RoleGuard allowed={['owner']}>
              <OwnerFleetPage />
            </RoleGuard>
          }
        />
        <Route
          path="/owner/performance"
          element={
            <RoleGuard allowed={['owner']}>
              <OwnerPerformancePage />
            </RoleGuard>
          }
        />
        <Route
          path="/owner/dues"
          element={
            <RoleGuard allowed={['owner']}>
              <OwnerReportsPage />
            </RoleGuard>
          }
        />

        <Route path="*" element={<HomeRedirect />} />
      </Route>
    </Routes>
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

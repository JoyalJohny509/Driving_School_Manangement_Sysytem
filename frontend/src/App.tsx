import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from '@/components/layout/AppShell'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ROLE_NAVIGATION } from '@/config/navigation'
import { RoleProvider } from '@/context/RoleContext'
import { LearnerDashboardPage } from '@/features/learner/pages/LearnerDashboardPage'
import { LearnerProgressPage } from '@/features/learner/pages/LearnerProgressPage'
import { LearnerSelfProfilePage } from '@/features/learner/pages/LearnerSelfProfilePage'
import { PracticeTestsPage } from '@/features/learner/pages/PracticeTestsPage'
import { EnquiriesPage } from '@/features/office/pages/EnquiriesPage'
import { EnrollmentsPage } from '@/features/office/pages/EnrollmentsPage'
import { LearnerProfilePage } from '@/features/office/pages/LearnerProfilePage'
import { LearnersPage } from '@/features/office/pages/LearnersPage'
import { LicenceManagementPage } from '@/features/office/pages/LicenceManagementPage'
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
import { OfficeDashboardPage } from '@/features/office/pages/OfficeDashboardPage'
import { queryClient } from '@/lib/query-client'
import { ModulePlaceholderPage } from '@/pages/ModulePlaceholderPage'
import { RoleDashboardPage } from '@/pages/RoleDashboardPage'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

function RoleRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/office" replace />} />
        <Route path="/office" element={<OfficeDashboardPage />} />
        <Route path="/office/leads" element={<EnquiriesPage />} />
        <Route path="/office/learners" element={<LearnersPage />} />
        <Route path="/office/enrollments" element={<EnrollmentsPage />} />
        <Route path="/office/licences" element={<LicenceManagementPage />} />
        <Route path="/office/instructors" element={<InstructorsPage />} />
        <Route path="/office/vehicles" element={<VehiclesPage />} />
        <Route path="/office/schedule" element={<SchedulingPage />} />
        <Route path="/office/payments" element={<PaymentsPage />} />
        <Route path="/instructor" element={<InstructorTodaySchedulePage />} />
        <Route path="/learner" element={<LearnerDashboardPage />} />
        <Route path="/learner/progress" element={<LearnerProgressPage />} />
        <Route
          path="/learner/practice-tests"
          element={<PracticeTestsPage />}
        />
        <Route path="/learner/profile" element={<LearnerSelfProfilePage />} />
        <Route path="/learner/payments" element={<LearnerSelfProfilePage />} />
        <Route path="/owner" element={<OwnerDashboardPage />} />
        <Route path="/owner/revenue" element={<OwnerRevenuePage />} />
        <Route path="/owner/expenses" element={<OwnerFleetPage />} />
        <Route path="/owner/performance" element={<OwnerPerformancePage />} />
        <Route path="/owner/dues" element={<OwnerReportsPage />} />
        <Route path="/owner/reports" element={<OwnerReportsPage />} />
        <Route
          path="/office/learners/:learnerId"
          element={<LearnerProfilePage />}
        />
        {(Object.keys(ROLE_CONFIG) as UserRole[]).map((roleKey) => {
          const basePath = ROLE_CONFIG[roleKey].basePath
          const navItems = ROLE_NAVIGATION[roleKey]
          return [
            ...(roleKey === 'office' ||
            roleKey === 'instructor' ||
            roleKey === 'learner' ||
            roleKey === 'owner'
              ? []
              : [
                  <Route
                    key={`${roleKey}-index`}
                    path={basePath}
                    element={<RoleDashboardPage />}
                  />,
                ]),
            ...navItems
              .slice(1)
              .filter(
                (item) =>
                  item.path !== '/office/leads' &&
                  item.path !== '/office/learners' &&
                  item.path !== '/office/enrollments' &&
                  item.path !== '/office/licences' &&
                  item.path !== '/office/instructors' &&
                  item.path !== '/office/vehicles' &&
                  item.path !== '/office/schedule' &&
                  item.path !== '/office/payments' &&
                  item.path !== '/learner/progress' &&
                  item.path !== '/learner/practice-tests' &&
                  item.path !== '/learner/profile' &&
                  item.path !== '/learner/payments' &&
                  item.path !== '/owner/revenue' &&
                  item.path !== '/owner/expenses' &&
                  item.path !== '/owner/performance' &&
                  item.path !== '/owner/dues' &&
                  item.path !== '/owner/reports'
              )
              .map((item) => (
                <Route
                  key={item.path}
                  path={item.path}
                  element={
                    <ModulePlaceholderPage
                      module={item}
                      roleLabel={ROLE_CONFIG[roleKey].label}
                    />
                  }
                />
              )),
          ]
        })}
        <Route path="*" element={<Navigate to="/office" replace />} />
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

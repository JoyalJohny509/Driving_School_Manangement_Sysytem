import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { RoleGuard } from '@/components/auth/RoleGuard'
import { AppShell } from '@/components/layout/AppShell'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RoleProvider } from '@/context/RoleContext'
import { LearnerDashboardPage } from '@/features/learner/pages/LearnerDashboardPage'
import { LearnerLessonsPage } from '@/features/learner/pages/LearnerLessonsPage'
import { LearnerProgressPage } from '@/features/learner/pages/LearnerProgressPage'
import { LearnerSelfProfilePage } from '@/features/learner/pages/LearnerSelfProfilePage'
import { PracticeTestsPage } from '@/features/learner/pages/PracticeTestsPage'
import { EnquiriesPage } from '@/features/office/pages/EnquiriesPage'
import { EnrollmentsPage } from '@/features/office/pages/EnrollmentsPage'
import { FinesPage } from '@/features/office/pages/FinesPage'
import { LearnerProfilePage } from '@/features/office/pages/LearnerProfilePage'
import { LearnersPage } from '@/features/office/pages/LearnersPage'
import { LicenceManagementPage } from '@/features/office/pages/LicenceManagementPage'
import { OfficeDashboardPage } from '@/features/office/pages/OfficeDashboardPage'
import { OwnerDashboardPage } from '@/features/owner/pages/OwnerDashboardPage'
import { OwnerFleetPage } from '@/features/owner/pages/OwnerFleetPage'
import { OwnerPerformancePage } from '@/features/owner/pages/OwnerPerformancePage'
import { OwnerReportsPage } from '@/features/owner/pages/OwnerReportsPage'
import { OwnerRevenuePage } from '@/features/owner/pages/OwnerRevenuePage'
import { ParentDashboardPage } from '@/features/parent/pages/ParentDashboardPage'
import { ParentLessonsPage } from '@/features/parent/pages/ParentLessonsPage'
import { ParentPaymentsPage } from '@/features/parent/pages/ParentPaymentsPage'
import { ParentProgressPage } from '@/features/parent/pages/ParentProgressPage'
import { PaymentsPage } from '@/features/payments/pages/PaymentsPage'
import { InstructorLearnersPage } from '@/features/scheduling/pages/InstructorLearnersPage'
import { InstructorNotesPage } from '@/features/scheduling/pages/InstructorNotesPage'
import { InstructorPickupsPage } from '@/features/scheduling/pages/InstructorPickupsPage'
import { InstructorTodaySchedulePage } from '@/features/scheduling/pages/InstructorTodaySchedulePage'
import { InstructorsPage } from '@/features/scheduling/pages/InstructorsPage'
import { SchedulingPage } from '@/features/scheduling/pages/SchedulingPage'
import { VehiclesPage } from '@/features/scheduling/pages/VehiclesPage'
import { queryClient } from '@/lib/query-client'
import { AccountSettingsPage } from '@/pages/AccountSettingsPage'
import { LoginPage } from '@/pages/LoginPage'

function RoleRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/office" replace />} />
        <Route path="/account" element={<AccountSettingsPage />} />

        {/* Office Role Routes */}
        <Route element={<RoleGuard allowedRoles={['office']} />}>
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

        {/* Parent Role Routes */}
        <Route element={<RoleGuard allowedRoles={['parent']} />}>
          <Route path="/parent" element={<ParentDashboardPage />} />
          <Route path="/parent/lessons" element={<ParentLessonsPage />} />
          <Route path="/parent/progress" element={<ParentProgressPage />} />
          <Route path="/parent/payments" element={<ParentPaymentsPage />} />
        </Route>

        {/* Instructor Role Routes */}
        <Route element={<RoleGuard allowedRoles={['instructor']} />}>
          <Route path="/instructor" element={<InstructorTodaySchedulePage />} />
          <Route path="/instructor/pickups" element={<InstructorPickupsPage />} />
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
          <Route path="/owner/performance" element={<OwnerPerformancePage />} />
          <Route path="/owner/dues" element={<OwnerReportsPage />} />
          <Route path="/owner/reports" element={<OwnerReportsPage />} />
        </Route>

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

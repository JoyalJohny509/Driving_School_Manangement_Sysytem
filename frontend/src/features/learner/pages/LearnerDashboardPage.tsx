import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  Share2,
  X,
} from 'lucide-react'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { StatCard } from '@/features/office/components/StatCard'
import { formatTimeRange } from '@/features/scheduling/utils/conflictDetection'
import { buildLearnerProgress3DData } from '@/features/office/utils/learnerProgressMapper'
import { useRole } from '@/context/RoleContext'
import { useLearnerDashboard } from '../hooks/useLearnerQueries'

const LearnerProgress3D = lazy(
  () => import('@/components/three/LearnerProgress3D')
)

export function LearnerDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useLearnerDashboard()
  const [dismissedIds, setDismissedIds] = useState<string[]>([])
  const { user } = useRole()
  const [copiedShare, setCopiedShare] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load Learner Dashboard"
        message="Could not fetch your learning summary. Please retry."
        error={error}
        onRetry={() => void refetch()}
      />
    )
  }

  const {
    learner,
    upcomingLessons,
    licence,
    eligibility,
    recentAttempts,
    announcements,
  } = data

  const remainingLessons = Math.max(
    0,
    learner.totalLessons - learner.completedLessons
  )
  const progressPct =
    learner.totalLessons > 0
      ? Math.round((learner.completedLessons / learner.totalLessons) * 100)
      : 0

  const latestAttempt = recentAttempts[0]

  // Build in-app notifications for this learner
  const notifications: Array<{
    id: string
    title: string
    detail: string
    tone: 'info' | 'warning' | 'success'
  }> = []

  if (upcomingLessons[0]) {
    const next = upcomingLessons[0]
    notifications.push({
      id: `notif-lesson-${next.id}`,
      title: `Upcoming Lesson Reminder: ${next.date} at ${next.startTime}`,
      detail: `Instructor: ${next.instructorName} · Pickup: ${next.pickupLocation}`,
      tone: 'info',
    })
  }

  if (latestAttempt) {
    notifications.push({
      id: `notif-test-${latestAttempt.id}`,
      title: `Practice Test Result: ${latestAttempt.scorePercent}% (${latestAttempt.passed ? 'Passed' : 'Needs Review'})`,
      detail: `${latestAttempt.correctCount}/${latestAttempt.totalQuestions} correct answers recorded.`,
      tone: latestAttempt.passed ? 'success' : 'warning',
    })
  }

  if (eligibility?.isExpired) {
    notifications.push({
      id: 'notif-lic-exp',
      title: 'Learner Licence Expired',
      detail: `Your learner licence expired on ${licence?.expiryDate}. Contact office for renewal.`,
      tone: 'warning',
    })
  } else if (
    eligibility?.isExpiringSoon &&
    eligibility.daysUntilExpiry !== null
  ) {
    notifications.push({
      id: 'notif-lic-soon',
      title: `Learner Licence Expiring in ${eligibility.daysUntilExpiry} days`,
      detail: `Valid until ${licence?.expiryDate}. Schedule your RTO test before expiry.`,
      tone: 'warning',
    })
  }

  const visibleNotifications = notifications.filter(
    (n) => !dismissedIds.includes(n.id)
  )

  return (
    <div className="space-y-6">
      {/* Profile & Course Banner */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{learner.id}</Badge>
                <Badge variant="outline" className="capitalize">
                  <Car className="mr-1 size-3" />
                  {learner.vehiclePreference}
                </Badge>
              </div>
              <CardTitle className="mt-2 text-xl sm:text-2xl">
                Welcome back, {learner.fullName}
              </CardTitle>
              <CardDescription className="mt-1">
                Enrolled Course: <strong>{learner.enrolledCourse}</strong>
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {user.progressCode && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard?.writeText(user.progressCode ?? '')
                    setCopiedCode(true)
                    window.setTimeout(() => setCopiedCode(false), 2000)
                  }}
                >
                  {copiedCode ? (
                    <Check className="size-4 text-status-ready" />
                  ) : (
                    <Share2 className="size-4" />
                  )}
                  <span className="font-mono">{user.progressCode}</span>
                  {copiedCode ? ' Copied' : ''}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const url = `${window.location.origin}/progress/${encodeURIComponent(learner.id)}`
                  void navigator.clipboard?.writeText(url)
                  setCopiedShare(true)
                  window.setTimeout(() => setCopiedShare(false), 2000)
                }}
              >
                {copiedShare ? (
                  <Check className="size-4 text-status-ready" />
                ) : (
                  <Share2 className="size-4" />
                )}
                {copiedShare ? 'Link Copied' : 'Share Progress Link'}
              </Button>
              <Button size="sm" asChild>
                <Link to="/learner/lessons">
                  <Calendar className="size-4" />
                  Schedule Session
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to="/learner/practice-tests">
                  <BookOpen className="size-4" />
                  Take Practice Test
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to="/learner/profile">My Profile</Link>
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Lesson KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Lessons"
          value={learner.totalLessons}
          subtitle="Included in course"
          icon={Calendar}
          tone="primary"
        />
        <StatCard
          title="Completed Lessons"
          value={learner.completedLessons}
          subtitle={`${progressPct}% of course complete`}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="Remaining Lessons"
          value={remainingLessons}
          subtitle="Available to schedule"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          title="Latest Practice Score"
          value={latestAttempt ? `${latestAttempt.scorePercent}%` : '—'}
          subtitle={
            latestAttempt
              ? latestAttempt.passed
                ? 'Passed mock theory'
                : 'Below passing target'
              : 'No attempts yet'
          }
          icon={Award}
          tone={latestAttempt?.passed ? 'success' : 'neutral'}
        />
      </div>

      {/* Interactive 3D Skill Track */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Interactive Skill Yard &amp; Instructor Handover
              </CardTitle>
              <CardDescription>
                {learner.vehiclePreference === 'car'
                  ? 'Hill-Start Ramp, Reverse Parking Bay & Steering/Signs zones'
                  : 'Figure-8 Cone Track synced to your lesson notes'}
              </CardDescription>
            </div>
            <Badge variant={progressPct >= 70 ? 'success' : 'warning'}>
              {progressPct}% Readiness
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={<Skeleton className="h-[265px] w-full rounded-lg" />}
          >
            <LearnerProgress3D
              progressData={buildLearnerProgress3DData(learner, licence ?? undefined)}
            />
          </Suspense>
        </CardContent>
      </Card>

      {/* Progress Bar & Licence Eligibility */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Course Completion Progress
                </CardTitle>
                <CardDescription>
                  {learner.completedLessons} of {learner.totalLessons} lessons
                  completed
                </CardDescription>
              </div>
              <Button size="sm" variant="ghost" asChild>
                <Link to="/learner/progress" className="gap-1">
                  Details
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {progressPct}% completed · {remainingLessons} lessons remaining
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="size-4 text-primary" />
              Learner Licence &amp; RTO Test Eligibility
            </CardTitle>
            <CardDescription>
              {licence?.licenceNumber
                ? `Licence No: ${licence.licenceNumber}`
                : 'Learner licence application in progress'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {eligibility?.state === 'eligible' ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">Eligible for RTO Driving Test</Badge>
                <span className="text-muted-foreground">
                  Valid until {licence?.expiryDate}
                </span>
              </div>
            ) : eligibility?.state === 'waiting_30_days' ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="warning">
                  {eligibility.remainingWaitingDays} days remaining
                </Badge>
                <span className="text-muted-foreground">
                  30-day waiting period from {licence?.issueDate}
                </span>
              </div>
            ) : eligibility?.state === 'expired' ? (
              <Badge variant="destructive">
                Expired on {licence?.expiryDate}
              </Badge>
            ) : (
              <Badge variant="outline">Pending Licence Issuance</Badge>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Notifications & Announcements */}
      {(visibleNotifications.length > 0 || announcements.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bell className="size-4 text-primary" />
                Your Reminders &amp; Alerts
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {visibleNotifications.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  All reminders dismissed.
                </p>
              ) : (
                visibleNotifications.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start justify-between gap-2 rounded-lg border p-3 text-xs"
                  >
                    <div className="flex items-start gap-2">
                      {n.tone === 'warning' ? (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                      ) : n.tone === 'success' ? (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                      ) : (
                        <Bell className="mt-0.5 size-4 shrink-0 text-primary" />
                      )}
                      <div>
                        <p className="font-semibold">{n.title}</p>
                        <p className="text-muted-foreground">{n.detail}</p>
                      </div>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-6 shrink-0"
                      onClick={() =>
                        setDismissedIds((prev) => [...prev, n.id])
                      }
                      aria-label="Dismiss notification"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Instructor &amp; School Announcements
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="rounded-lg border bg-muted/30 p-3 text-xs"
                >
                  <p className="font-semibold">{ann.title}</p>
                  <p className="mt-0.5 text-muted-foreground">{ann.message}</p>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    — {ann.author}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Upcoming Lessons & Recent Test Results */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Upcoming Scheduled Lessons
            </CardTitle>
            <CardDescription>
              Your confirmed driving sessions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingLessons.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No upcoming lessons scheduled.
              </p>
            ) : (
              upcomingLessons.map((lesson) => (
                <div
                  key={lesson.id}
                  className="space-y-1 rounded-lg border p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{lesson.date}</span>
                    <Badge variant="outline" className="font-mono">
                      {formatTimeRange(
                        lesson.startTime,
                        lesson.durationMinutes
                      )}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    Instructor: {lesson.instructorName} · Vehicle:{' '}
                    {lesson.vehicleRegistration}
                  </p>
                  <p className="flex items-center gap-1 text-muted-foreground">
                    <MapPin className="size-3.5" />
                    {lesson.pickupLocation}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">
                Recent Practice Test Results
              </CardTitle>
              <CardDescription>
                Theory mock test history
              </CardDescription>
            </div>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/learner/practice-tests" className="gap-1">
                Practice
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentAttempts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No practice test attempts recorded yet.
              </p>
            ) : (
              recentAttempts.slice(0, 3).map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between rounded-lg border p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold">
                      Score: {att.scorePercent}% ({att.correctCount}/
                      {att.totalQuestions})
                    </p>
                    <p className="text-muted-foreground">
                      {new Date(att.submittedAt).toLocaleDateString()} · Passing:{' '}
                      {att.passingPercent}%
                    </p>
                  </div>
                  <Badge variant={att.passed ? 'success' : 'destructive'}>
                    {att.passed ? 'Passed' : 'Failed'}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}


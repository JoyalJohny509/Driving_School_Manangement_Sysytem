import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  IndianRupee,
  ShieldAlert,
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
import { useLearnerDashboard } from '@/features/learner/hooks/useLearnerQueries'
import { StatCard } from '@/features/office/components/StatCard'
import { formatTimeRange } from '@/features/scheduling/utils/conflictDetection'

export function ParentDashboardPage() {
  const { data, isLoading, isError, refetch } = useLearnerDashboard()

  if (isLoading) return <LoadingState rows={5} />
  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load Parent Portal"
        message="Could not fetch linked learner progress. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const {
    learner,
    upcomingLessons,
    completedLessons,
    enrollment,
    skillAreas,
  } = data
  const remaining = Math.max(0, learner.totalLessons - learner.completedLessons)
  const pct = Math.round(
    (learner.completedLessons / learner.totalLessons) * 100
  )

  return (
    <div className="space-y-6">
      <Card className="border-primary/15 bg-gradient-to-br from-primary/5 via-card to-card">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">Linked Learner: {learner.id}</Badge>
                <Badge variant="outline" className="gap-1">
                  <ShieldAlert className="size-3" />
                  Parent Access Scoped
                </Badge>
              </div>
              <CardTitle className="mt-2 text-xl">
                {learner.fullName} — {learner.enrolledCourse}
              </CardTitle>
              <CardDescription className="mt-1">
                Vehicle: <span className="capitalize">{learner.vehiclePreference}</span>{' '}
                · Phone: {learner.phone}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" asChild>
                <Link to="/parent/progress">Skill Progress</Link>
              </Button>
              <Button size="sm" asChild>
                <Link to="/parent/payments">Payment Status</Link>
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Completed Lessons"
          value={learner.completedLessons}
          subtitle={`${pct}% of ${learner.totalLessons} lessons`}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="Remaining Lessons"
          value={remaining}
          subtitle="Scheduled or available"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          title="Upcoming Lessons"
          value={upcomingLessons.length}
          subtitle="Confirmed sessions"
          icon={Calendar}
          tone="primary"
        />
        <StatCard
          title="Outstanding Dues"
          value={`₹${(enrollment?.balance ?? learner.pendingAmount).toLocaleString('en-IN')}`}
          subtitle={`Paid: ₹${(enrollment?.paidAmount ?? 6000).toLocaleString('en-IN')}`}
          icon={IndianRupee}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">
                Upcoming Lesson Schedule
              </CardTitle>
              <CardDescription>
                Next sessions for {learner.fullName}
              </CardDescription>
            </div>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/parent/lessons" className="gap-1">
                View all
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {upcomingLessons.length === 0 ? (
              <p className="py-4 text-center text-muted-foreground">
                No upcoming lessons scheduled.
              </p>
            ) : (
              upcomingLessons.slice(0, 3).map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div>
                    <p className="font-semibold">
                      {l.date} · {formatTimeRange(l.startTime, l.durationMinutes)}
                    </p>
                    <p className="text-muted-foreground">
                      Instructor: {l.instructorName} · {l.pickupLocation}
                    </p>
                  </div>
                  <Badge variant="outline" className="gap-1 font-mono">
                    <Car className="size-3" />
                    {l.vehicleRegistration}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">
                Skill Progress &amp; Feedback
              </CardTitle>
              <CardDescription>
                Latest instructor evaluations
              </CardDescription>
            </div>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/parent/progress" className="gap-1">
                Details
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {skillAreas.slice(0, 3).map((s) => (
              <div key={s.area} className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-medium">{s.area}</span>
                  <span>{s.score.toFixed(1)}/5</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${(s.score / 5) * 100}%` }}
                  />
                </div>
              </div>
            ))}
            {completedLessons[0]?.notes && (
              <p className="rounded bg-muted/40 p-2 text-muted-foreground">
                Latest feedback: {completedLessons[0].notes}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}


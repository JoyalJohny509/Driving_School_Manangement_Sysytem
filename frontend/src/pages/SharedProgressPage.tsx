import { lazy, Suspense } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Car, CheckCircle2, Clock, ShieldCheck } from 'lucide-react'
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
import { Skeleton } from '@/components/ui/skeleton'
import { useLearnerDetail } from '@/features/office/hooks/useOfficeQueries'

const TestRoad3D = lazy(() => import('@/components/three/TestRoad3D'))

/**
 * Public read-only progress page shared with parents/guardians via link
 * (`/progress/:learnerId`) — replaces the standalone Parent login role.
 */
export function SharedProgressPage() {
  const { learnerId = '' } = useParams<{ learnerId: string }>()
  const { data, isLoading, isError, refetch } = useLearnerDetail(learnerId)

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <LoadingState rows={4} />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <ErrorState
          title="Progress link not found"
          message="This read-only progress link may be invalid or expired."
          onRetry={() => void refetch()}
        />
      </div>
    )
  }

  const { learner, lessons } = data
  const remaining = Math.max(0, learner.totalLessons - learner.completedLessons)
  const testPlate =
    learner.vehiclePreference === 'car' ? 'KA-03-DS-4410' : 'KA-05-DS-1108'

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="inline-flex size-6 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
              F
            </span>
            <span>FirstGear</span>
            <Badge variant="secondary">Read-Only Progress</Badge>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/login">Sign In</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <Card className="py-5">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 px-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold">{learner.fullName}</h1>
                <Badge variant="outline" className="gap-1 font-mono text-[11px]">
                  <Car className="size-3" />
                  Test Car: {testPlate}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground tabular-nums">
                {learner.enrolledCourse} · Lesson {learner.completedLessons} of{' '}
                {learner.totalLessons} · {remaining} remaining
              </p>
            </div>
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="size-3" />
              Verified by FirstGear
            </Badge>
          </CardContent>
        </Card>

        <Card className="py-5">
          <CardHeader className="px-5 pb-2">
            <CardTitle className="text-sm font-medium">
              Road to RTO Test Day
            </CardTitle>
            <CardDescription className="text-xs">
              Live progress snapshot shared with family &amp; guardians
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <Suspense
              fallback={<Skeleton className="h-[240px] w-full rounded-lg" />}
            >
              <TestRoad3D
                vehicleType={
                  learner.vehiclePreference === 'car' ? 'car' : 'scooter'
                }
                completedLessons={learner.completedLessons}
                totalLessons={learner.totalLessons}
                daysUntilTest={8}
                vehiclePlate={testPlate}
                cones={learner.skills.slice(0, 4).map((s) => ({
                  label: s.skill.split(' ')[0],
                  score: s.score,
                }))}
              />
            </Suspense>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="py-5">
            <CardHeader className="px-5 pb-3">
              <CardTitle className="text-sm font-medium">
                Skill Readiness
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 px-5 text-xs">
              {learner.skills.map((skill) => (
                <div
                  key={skill.skill}
                  className="flex items-center justify-between rounded-md border border-border px-3 py-2"
                >
                  <span>{skill.skill}</span>
                  <Badge
                    variant={
                      skill.score >= 4
                        ? 'success'
                        : skill.score >= 3
                          ? 'warning'
                          : 'destructive'
                    }
                    className="tabular-nums"
                  >
                    {skill.score.toFixed(1)}/5
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="py-5">
            <CardHeader className="px-5 pb-3">
              <CardTitle className="text-sm font-medium">
                Recent Sessions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 px-5 text-xs">
              {lessons.length === 0 ? (
                <p className="text-muted-foreground">
                  No lessons recorded yet.
                </p>
              ) : (
                lessons.slice(0, 4).map((les) => (
                  <div
                    key={les.id}
                    className="flex items-center justify-between rounded-md border border-border px-3 py-2"
                  >
                    <div className="space-y-0.5">
                      <p className="font-medium tabular-nums">
                        {les.date} · {les.timeSlot}
                      </p>
                      <p className="text-muted-foreground">
                        {les.instructorName}
                      </p>
                    </div>
                    <Badge
                      variant={
                        les.status === 'completed' ? 'success' : 'secondary'
                      }
                      className="gap-1 capitalize"
                    >
                      {les.status === 'completed' ? (
                        <CheckCircle2 className="size-3" />
                      ) : (
                        <Clock className="size-3" />
                      )}
                      {les.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}


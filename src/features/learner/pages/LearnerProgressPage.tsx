import { AlertCircle, CheckCircle2, Star } from 'lucide-react'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useLearnerDashboard } from '../hooks/useLearnerQueries'

export function LearnerProgressPage() {
  const { data, isLoading, isError, refetch } = useLearnerDashboard()

  if (isLoading) {
    return <LoadingState rows={4} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load learning progress"
        message="Could not fetch your skill matrix and lesson feedback. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  const { learner, completedLessons, skillAreas } = data
  const needsImprovement = skillAreas.filter((s) => s.score < 3.8)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Learning Progress &amp; Skill Matrix
        </h2>
        <p className="text-sm text-muted-foreground">
          {learner.enrolledCourse} · {learner.completedLessons} of{' '}
          {learner.totalLessons} lessons completed
        </p>
      </div>

      {/* Skill Areas */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Driving Skill Breakdown</CardTitle>
            <CardDescription>
              Evaluated by your instructor after each practical session
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {skillAreas.map((item) => {
              const pct = Math.round((item.score / 5) * 100)
              const isWeak = item.score < 3.8
              return (
                <div key={item.area} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{item.area}</span>
                    <span className="text-muted-foreground">
                      {item.score.toFixed(1)} / 5.0
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isWeak ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {item.tip}
                  </p>
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Focus Areas</CardTitle>
            <CardDescription>
              Skills needing extra practice before your RTO test
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {needsImprovement.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-600">
                <CheckCircle2 className="size-4" />
                <span>All skill areas are on track!</span>
              </div>
            ) : (
              needsImprovement.map((item) => (
                <div
                  key={item.area}
                  className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-xs dark:border-amber-900 dark:bg-amber-950/20"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <AlertCircle className="size-3.5" />
                    <span>
                      {item.area} ({item.score.toFixed(1)}/5)
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">{item.tip}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Completed Lessons & Instructor Feedback */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Completed Lessons &amp; Instructor Feedback
          </CardTitle>
          <CardDescription>
            Session notes and ratings from your completed driving lessons
          </CardDescription>
        </CardHeader>
        <CardContent>
          {completedLessons.length === 0 ? (
            <EmptyState
              title="No completed lessons yet"
              description="Feedback from your driving instructor will appear here after your first session."
            />
          ) : (
            <div className="space-y-3">
              {completedLessons.map((lesson) => (
                <div
                  key={lesson.id}
                  className="flex flex-col gap-2 rounded-lg border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{lesson.date}</span>
                      <Badge variant="outline">{lesson.timeSlot}</Badge>
                      <Badge variant="success">Completed</Badge>
                    </div>
                    <p className="text-muted-foreground">
                      Instructor: {lesson.instructorName} · Vehicle:{' '}
                      {lesson.vehiclePlate}
                    </p>
                    {lesson.notes && (
                      <p className="text-foreground/90">
                        Feedback: {lesson.notes}
                      </p>
                    )}
                  </div>
                  {lesson.rating !== undefined && (
                    <div className="inline-flex items-center gap-1 self-start rounded-md bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-700 dark:text-amber-400 sm:self-center">
                      <Star className="size-3.5 fill-current" />
                      {lesson.rating}/5
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}


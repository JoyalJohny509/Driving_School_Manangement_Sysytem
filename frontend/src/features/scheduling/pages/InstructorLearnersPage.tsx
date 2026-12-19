import { CheckCircle2, Clock } from 'lucide-react'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  useLearners,
  useLicences,
} from '@/features/office/hooks/useOfficeQueries'
import { evaluateLicenceEligibility } from '@/features/office/utils/licenceEligibility'
import { useScheduledLessons } from '../hooks/useSchedulingQueries'

export function InstructorLearnersPage() {
  const { data: learners, isLoading, isError, refetch } = useLearners()
  const { data: licences = [] } = useLicences()
  const { data: lessons = [] } = useScheduledLessons()

  if (isLoading) return <LoadingState rows={4} />
  if (isError || !learners) {
    return (
      <ErrorState
        title="Unable to load learner progress"
        message="Could not fetch learner skill matrix."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Learner Progress &amp; RTO Test Readiness
        </h2>
        <p className="text-sm text-muted-foreground">
          Review skill scores, completed/remaining lessons, handover notes, and
          actual driving test readiness across instructors.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {learners.map((learner) => {
          const remaining = Math.max(
            0,
            learner.totalLessons - learner.completedLessons
          )
          const pct = Math.round(
            (learner.completedLessons / learner.totalLessons) * 100
          )
          const licence = licences.find((l) => l.learnerId === learner.id)
          const eligibility = licence
            ? evaluateLicenceEligibility(licence)
            : null
          const avgSkill =
            learner.skills.length > 0
              ? learner.skills.reduce((s, k) => s + k.score, 0) /
                learner.skills.length
              : 0
          const isTestReady =
            Boolean(eligibility?.isEligibleForTest) &&
            pct >= 50 &&
            avgSkill >= 3.5
          const recentNotes = lessons.filter(
            (l) => l.learnerId === learner.id && l.notes
          )

          return (
            <Card key={learner.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      {learner.fullName}
                    </CardTitle>
                    <CardDescription>
                      {learner.enrolledCourse} · {learner.completedLessons}/
                      {learner.totalLessons} lessons ({remaining} left)
                    </CardDescription>
                  </div>
                  {isTestReady ? (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="size-3.5" />
                      Test Ready
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1">
                      <Clock className="size-3.5" />
                      In Training
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {learner.skills.map((s) => (
                    <div
                      key={s.skill}
                      className="flex items-center justify-between rounded border px-2.5 py-1.5"
                    >
                      <span>{s.skill}</span>
                      <span className="font-semibold">
                        {s.score.toFixed(1)}/5
                      </span>
                    </div>
                  ))}
                </div>

                {recentNotes.length > 0 && (
                  <div className="rounded-lg bg-muted/40 p-2.5">
                    <p className="font-semibold text-muted-foreground">
                      Latest Handover Note:
                    </p>
                    <p className="mt-0.5">{recentNotes[0].notes}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}


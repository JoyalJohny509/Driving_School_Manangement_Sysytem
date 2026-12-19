import { Calendar, Clock, MapPin } from 'lucide-react'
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
import { useLearnerDashboard } from '@/features/learner/hooks/useLearnerQueries'
import { formatTimeRange } from '@/features/scheduling/utils/conflictDetection'

export function ParentLessonsPage() {
  const { data, isLoading, isError, refetch } = useLearnerDashboard()

  if (isLoading) return <LoadingState rows={4} />
  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load lesson schedule"
        message="Could not fetch linked learner's lessons."
        onRetry={() => void refetch()}
      />
    )
  }

  const { learner, upcomingLessons, completedLessons } = data

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Lesson Schedule — {learner.fullName}
        </h2>
        <p className="text-sm text-muted-foreground">
          Upcoming and completed driving sessions ({learner.completedLessons}/
          {learner.totalLessons} completed).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Upcoming Sessions</CardTitle>
          <CardDescription>Confirmed driving slots</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {upcomingLessons.length === 0 ? (
            <EmptyState
              title="No upcoming lessons"
              description="No future sessions are scheduled yet."
            />
          ) : (
            upcomingLessons.map((l) => (
              <div key={l.id} className="space-y-1 rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="gap-1">
                    <Calendar className="size-3" />
                    {l.date}
                  </Badge>
                  <Badge variant="secondary" className="gap-1 font-mono">
                    <Clock className="size-3" />
                    {formatTimeRange(l.startTime, l.durationMinutes)}
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  Instructor: {l.instructorName} · Vehicle:{' '}
                  {l.vehicleRegistration}
                </p>
                <p className="flex items-center gap-1 text-muted-foreground">
                  <MapPin className="size-3.5" />
                  {l.pickupLocation}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Completed Lessons</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {completedLessons.map((l) => (
            <div key={l.id} className="space-y-1 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {l.date} ({l.timeSlot})
                </span>
                <Badge variant="success">Completed</Badge>
              </div>
              <p className="text-muted-foreground">
                Instructor: {l.instructorName} · {l.vehiclePlate}
              </p>
              {l.notes && <p>Feedback: {l.notes}</p>}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}


import { MapPin, Phone, Clock, Car } from 'lucide-react'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { useScheduledLessons } from '../hooks/useSchedulingQueries'
import { formatTimeRange } from '../utils/conflictDetection'

const TODAY = '2026-12-19'

export function InstructorPickupsPage() {
  const { data: lessons, isLoading, isError, refetch } = useScheduledLessons()

  if (isLoading) return <LoadingState rows={4} />
  if (isError || !lessons) {
    return (
      <ErrorState
        title="Unable to load pickups"
        message="Could not fetch today's pickup details."
        onRetry={() => void refetch()}
      />
    )
  }

  const todaysPickups = lessons
    .filter((l) => l.date === TODAY && l.status !== 'cancelled')
    .sort((a, b) => a.startTime.localeCompare(b.startTime))

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Today&apos;s Pickup Details ({TODAY})
        </h2>
        <p className="text-sm text-muted-foreground">
          Home pickup locations, learner contact numbers, and assigned vehicles.
        </p>
      </div>

      {todaysPickups.length === 0 ? (
        <EmptyState
          title="No pickups scheduled today"
          description="Scheduled home pickups will appear here."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {todaysPickups.map((lesson) => (
            <Card key={lesson.id} className="py-4">
              <CardContent className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {lesson.learnerName}
                  </span>
                  <Badge variant="outline" className="gap-1 font-mono">
                    <Clock className="size-3" />
                    {formatTimeRange(lesson.startTime, lesson.durationMinutes)}
                  </Badge>
                </div>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <MapPin className="size-3.5 text-primary" />
                  {lesson.pickupLocation}
                </p>
                <div className="flex flex-wrap gap-4 pt-1 text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="size-3.5" />
                    {lesson.learnerPhone}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Car className="size-3.5" />
                    {lesson.vehicleRegistration}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}


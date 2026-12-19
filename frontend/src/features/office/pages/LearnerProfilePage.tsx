import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  Car,
  CreditCard,
  FileCheck2,
  Mail,
  MapPin,
  Phone,
  Star,
} from 'lucide-react'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
  LearnerStatusBadge,
  LicenceStatusBadge,
} from '../components/StatusBadges'
import { useLearnerDetail } from '../hooks/useOfficeQueries'

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function LearnerProfilePage() {
  const { learnerId = '' } = useParams<{ learnerId: string }>()
  const { data, isLoading, isError, refetch } = useLearnerDetail(learnerId)

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Learner not found"
        message="Unable to load this learner's profile. They may have been removed."
        onRetry={() => void refetch()}
      />
    )
  }

  const { learner, lessons } = data
  const progressPct = Math.round(
    (learner.completedLessons / learner.totalLessons) * 100
  )
  const remainingLessons = Math.max(
    0,
    learner.totalLessons - learner.completedLessons
  )

  return (
    <div className="space-y-6">
      {/* Breadcrumb Back */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/office/learners" className="gap-1.5">
            <ArrowLeft className="size-4" />
            Back to Learners
          </Link>
        </Button>
        {learner.sourceEnquiryId && (
          <Badge variant="outline">
            Converted from {learner.sourceEnquiryId}
          </Badge>
        )}
      </div>

      {/* Learner Header Card */}
      <Card>
        <CardContent className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <Avatar className="size-14 border">
              <AvatarFallback className="bg-primary/10 text-base text-primary">
                {getInitials(learner.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold">{learner.fullName}</h2>
                <LearnerStatusBadge status={learner.status} />
                <Badge variant="outline" className="capitalize">
                  <Car className="mr-1 size-3" />
                  {learner.vehiclePreference}
                </Badge>
              </div>
              <p className="text-sm font-medium text-muted-foreground">
                {learner.enrolledCourse} · Joined {learner.joinedAt}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Phone className="size-3.5" />
                  {learner.phone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="size-3.5" />
                  {learner.email}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" />
                  {learner.address}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 sm:text-right">
            <div className="rounded-lg border px-4 py-2.5">
              <p className="text-xs text-muted-foreground">Remaining Lessons</p>
              <p className="text-xl font-bold">{remainingLessons}</p>
            </div>
            <div className="rounded-lg border px-4 py-2.5">
              <p className="text-xs text-muted-foreground">Pending Dues</p>
              <p className="text-xl font-bold">
                ₹{learner.pendingAmount.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Progress & Licence Details */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Progress & Skill Breakdown */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">
              Course Progress &amp; Skill Overview
            </CardTitle>
            <CardDescription>
              {learner.completedLessons} of {learner.totalLessons} lessons
              completed ({progressPct}%)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <Separator />

            <div className="grid gap-4 sm:grid-cols-2">
              {learner.skills.map((item) => {
                const pct = Math.round((item.score / 5) * 100)
                return (
                  <div key={item.skill} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{item.skill}</span>
                      <span className="text-muted-foreground">
                        {item.score.toFixed(1)} / 5.0
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Licence & Emergency Info */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Licence &amp; Personal</CardTitle>
            <CardDescription>Compliance and emergency contact</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <FileCheck2 className="size-4" />
                Licence Status
              </span>
              <LicenceStatusBadge status={learner.licenceStatus} />
            </div>
            {learner.licenceNumber && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Licence No.</span>
                <span className="font-mono text-xs font-medium">
                  {learner.licenceNumber}
                </span>
              </div>
            )}
            {learner.licenceExpiry && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Expiry Date</span>
                <span>{learner.licenceExpiry}</span>
              </div>
            )}
            <Separator />
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Calendar className="size-4" />
                Date of Birth
              </span>
              <span>{learner.dateOfBirth}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <CreditCard className="size-4" />
                Emergency Contact
              </span>
              <span>{learner.emergencyContact}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Lesson History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lesson History</CardTitle>
          <CardDescription>
            Scheduled and completed driving sessions for {learner.fullName}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {lessons.length === 0 ? (
            <EmptyState
              title="No lessons recorded yet"
              description="Lessons scheduled for this learner will appear here."
            />
          ) : (
            <div className="space-y-3">
              {lessons.map((lesson) => (
                <div
                  key={lesson.id}
                  className="flex flex-col gap-2 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{lesson.date}</span>
                      <Badge variant="outline">{lesson.timeSlot}</Badge>
                      <Badge
                        variant={
                          lesson.status === 'completed'
                            ? 'success'
                            : lesson.status === 'cancelled'
                              ? 'destructive'
                              : 'secondary'
                        }
                        className="capitalize"
                      >
                        {lesson.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Instructor: {lesson.instructorName} · Vehicle:{' '}
                      {lesson.vehiclePlate} · Pickup: {lesson.pickupLocation}
                    </p>
                    {lesson.notes && (
                      <p className="text-xs text-foreground/90">
                        Note: {lesson.notes}
                      </p>
                    )}
                  </div>
                  {lesson.rating !== undefined && (
                    <div className="inline-flex items-center gap-1 self-start rounded-md bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-400 sm:self-center">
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


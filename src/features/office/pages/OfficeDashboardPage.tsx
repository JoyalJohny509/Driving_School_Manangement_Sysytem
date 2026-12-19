import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  Car,
  CreditCard,
  Plus,
  UserCheck,
  UserPlus,
  Users,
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
import { EnquiryFormDialog } from '../components/EnquiryFormDialog'
import { LearnerFormDialog } from '../components/LearnerFormDialog'
import { StatCard } from '../components/StatCard'
import {
  EnquirySourceBadge,
  EnquiryStatusBadge,
} from '../components/StatusBadges'
import { useOfficeDashboard } from '../hooks/useOfficeQueries'
import type { Enquiry } from '../types'

export function OfficeDashboardPage() {
  const navigate = useNavigate()
  const { data, isLoading, isError, refetch } = useOfficeDashboard()

  const [enquiryOpen, setEnquiryOpen] = useState(false)
  const [learnerOpen, setLearnerOpen] = useState(false)
  const [convertEnquiry, setConvertEnquiry] = useState<Enquiry | null>(null)

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load Office Dashboard"
        message="Could not fetch office metrics. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Front-Desk Operations
          </h2>
          <p className="text-sm text-muted-foreground">
            Live snapshot of learners, enquiries, today&apos;s lessons, and fleet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setEnquiryOpen(true)}>
            <Plus className="size-4" />
            New Enquiry
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setConvertEnquiry(null)
              setLearnerOpen(true)
            }}
          >
            <UserPlus className="size-4" />
            Add Learner
          </Button>
          <Button size="sm" variant="secondary" asChild>
            <Link to="/office/leads">All Enquiries</Link>
          </Button>
          <Button size="sm" variant="secondary" asChild>
            <Link to="/office/learners">All Learners</Link>
          </Button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total Learners"
          value={data.totalLearners}
          subtitle="Registered in driving school"
          icon={Users}
          tone="primary"
        />
        <StatCard
          title="Active Learners"
          value={data.activeLearners}
          subtitle="Currently taking lessons"
          icon={UserCheck}
          tone="success"
        />
        <StatCard
          title="New Enquiries"
          value={data.newEnquiries}
          subtitle="Awaiting first follow-up"
          icon={UserPlus}
          tone="warning"
        />
        <StatCard
          title="Today's Scheduled Lessons"
          value={data.todaysScheduledLessons}
          subtitle="Active slots for today"
          icon={Calendar}
          tone="primary"
        />
        <StatCard
          title="Pending Payments"
          value={`₹${data.pendingPaymentsAmount.toLocaleString('en-IN')}`}
          subtitle={`Across ${data.pendingPaymentsCount} learner accounts`}
          icon={CreditCard}
          tone="warning"
        />
        <StatCard
          title="Available Vehicles"
          value={`${data.availableVehicles} / ${data.totalVehicles}`}
          subtitle="Ready for dispatch"
          icon={Car}
          tone="success"
        />
      </div>

      {/* Recent Enquiries & Upcoming Lessons */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Enquiries */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Recent Enquiries</CardTitle>
              <CardDescription>
                Latest leads ready for follow-up or enrolment
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/office/leads" className="gap-1">
                View all
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentEnquiries.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No enquiries recorded yet.
              </p>
            ) : (
              data.recentEnquiries.map((enq) => (
                <div
                  key={enq.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{enq.learnerName}</span>
                      <EnquiryStatusBadge status={enq.status} />
                      <EnquirySourceBadge source={enq.source} />
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {enq.phone} · {enq.courseInterest} · {enq.preferredPickupTime}
                    </p>
                  </div>
                  {enq.status !== 'converted' && enq.status !== 'lost' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setConvertEnquiry(enq)
                        setLearnerOpen(true)
                      }}
                    >
                      Convert
                    </Button>
                  ) : enq.convertedLearnerId ? (
                    <Button size="sm" variant="ghost" asChild>
                      <Link to={`/office/learners/${enq.convertedLearnerId}`}>
                        View Learner
                      </Link>
                    </Button>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Upcoming Lessons */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">
                Today&apos;s Upcoming Lessons
              </CardTitle>
              <CardDescription>
                Scheduled pickups and instructor assignments
              </CardDescription>
            </div>
            <Badge variant="outline">
              {data.upcomingLessons.length} scheduled
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.upcomingLessons.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No lessons scheduled for today.
              </p>
            ) : (
              data.upcomingLessons.map((lesson) => (
                <div
                  key={lesson.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/office/learners/${lesson.learnerId}`}
                        className="font-medium hover:text-primary hover:underline"
                      >
                        {lesson.learnerName}
                      </Link>
                      <Badge variant="secondary">{lesson.timeSlot}</Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      Instructor: {lesson.instructorName} · {lesson.vehiclePlate} ·{' '}
                      {lesson.pickupLocation}
                    </p>
                  </div>
                  <Badge variant="success">Scheduled</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dialogs */}
      <EnquiryFormDialog open={enquiryOpen} onOpenChange={setEnquiryOpen} />
      <LearnerFormDialog
        open={learnerOpen}
        onOpenChange={(open) => {
          setLearnerOpen(open)
          if (!open) setConvertEnquiry(null)
        }}
        sourceEnquiry={convertEnquiry}
        onConverted={(learner) => {
          navigate(`/office/learners/${learner.id}`)
        }}
      />
    </div>
  )
}


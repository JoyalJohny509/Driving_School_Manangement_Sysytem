import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Car,
  Check,
  Clock,
  Download,
  FileCheck2,
  FileText,
  IndianRupee,
  Share2,
  Wrench,
} from 'lucide-react'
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
import { ROLE_NAVIGATION } from '@/config/navigation'
import { useRole } from '@/context/RoleContext'
import { GstInvoiceDialog } from '@/features/payments/components/GstInvoiceDialog'
import { useLearners, useLicences } from '@/features/office/hooks/useOfficeQueries'
import { buildLearnerProgress3DData } from '@/features/office/utils/learnerProgressMapper'
import { usePayments } from '@/features/payments/hooks/usePaymentsQueries'
import type { PaymentTransaction } from '@/features/payments/types'
import { ROLE_CONFIG } from '@/types/roles'

const LearnerProgress3D = lazy(
  () => import('@/components/three/LearnerProgress3D')
)

type OwnerRange = 'today' | 'week' | 'month'

const OWNER_STATS: Record<
  OwnerRange,
  {
    courses: Array<{ name: string; revenue: string }>
    pendingDues: string
    fleetCost: string
    breakdowns: string
    passRate: string
    conversion: string
  }
> = {
  today: {
    courses: [
      { name: 'Two-Wheeler', revenue: '₹7,000' },
      { name: 'Car Learner', revenue: '₹15,000' },
      { name: 'Car + Licence', revenue: '₹10,500' },
      { name: 'Refresher', revenue: '₹2,100' },
    ],
    pendingDues: '₹14,500',
    fleetCost: '₹2,450',
    breakdowns: '1 alert',
    passRate: '100%',
    conversion: '33%',
  },
  week: {
    courses: [
      { name: 'Two-Wheeler', revenue: '₹28,000' },
      { name: 'Car Learner', revenue: '₹67,500' },
      { name: 'Car + Licence', revenue: '₹42,000' },
      { name: 'Refresher', revenue: '₹9,800' },
    ],
    pendingDues: '₹48,200',
    fleetCost: '₹18,900',
    breakdowns: '2 alerts',
    passRate: '84%',
    conversion: '31%',
  },
  month: {
    courses: [
      { name: 'Two-Wheeler', revenue: '₹1,12,000' },
      { name: 'Car Learner', revenue: '₹2,85,000' },
      { name: 'Car + Licence', revenue: '₹1,68,000' },
      { name: 'Refresher', revenue: '₹35,700' },
    ],
    pendingDues: '₹92,400',
    fleetCost: '₹74,200',
    breakdowns: '3 alerts',
    passRate: '82%',
    conversion: '29%',
  },
}

const PARENT_SKILLS = [
  { name: 'Steering', score: 4.5, label: 'Good', variant: 'success' as const },
  {
    name: 'Clutch & Brake',
    score: 3.4,
    label: 'Needs Practice',
    variant: 'warning' as const,
  },
  {
    name: 'Hill Start',
    score: 2.6,
    label: 'Weak',
    variant: 'destructive' as const,
  },
  {
    name: 'Reverse Parking',
    score: 4.2,
    label: 'Good',
    variant: 'success' as const,
  },
]

const RTO_STEPS = ['Docs', 'LL Issued', 'Test Booked', 'Passed'] as const

function ParentReadOnlyView() {
  const { data: payments = [] } = usePayments()
  const { data: learners = [] } = useLearners()
  const { data: licences = [] } = useLicences()
  const [invoiceTx, setInvoiceTx] = useState<PaymentTransaction | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)

  const learner = learners[0]
  const licence = learner
    ? licences.find((l) => l.learnerId === learner.id)
    : undefined
  const progressData = learner
    ? buildLearnerProgress3DData(learner, licence)
    : {
        vehicleKind: 'car' as const,
        totalLessons: 20,
        lessonsRemaining: 8,
        skillScores: {
          Steering: 4.5,
          'Clutch & Brake': 3.4,
          'Hill Start': 2.6,
          'Reverse Parking': 4.2,
        },
        theoryTestPassed: true,
        licenceStage: 'waiting_30_days' as const,
        testVehicleReg: 'KA-03-DS-4410',
        daysUntilEligible: 8,
      }

  const latestInvoice =
    (learner ? payments.find((p) => p.learnerId === learner.id) : undefined) ??
    payments[0] ??
    null

  const handleCopyShareLink = () => {
    if (!learner) return
    const url = `${window.location.origin}/progress/${encodeURIComponent(learner.id)}`
    void navigator.clipboard?.writeText(url)
    setCopiedLink(true)
    window.setTimeout(() => setCopiedLink(false), 2000)
  }

  return (
    <div className="space-y-6">
      {/* 1. Header Strip */}
      <Card className="py-5">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 px-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">Read-Only View</Badge>
              <Badge variant="outline">Home Pick-up</Badge>
            </div>
            <h2 className="text-xl font-semibold">
              {learner ? `${learner.fullName} · ${learner.enrolledCourse}` : 'No linked learner'}
            </h2>
            <p className="text-sm text-muted-foreground tabular-nums">
              {learner
                ? `${learner.completedLessons} of ${learner.totalLessons} completed · ${Math.max(0, learner.totalLessons - learner.completedLessons)} remaining`
                : 'Use /track with a progress code to view a learner snapshot.'}
            </p>
          </div>

          <Button size="sm" variant="outline" onClick={handleCopyShareLink}>
            {copiedLink ? (
              <Check className="size-3.5 text-status-ready" />
            ) : (
              <Share2 className="size-3.5" />
            )}
            {copiedLink ? 'Link Copied' : 'Share Progress Link'}
          </Button>
        </CardContent>
      </Card>

      {/* 2. Instructor Skill Handover (Read-Only) + TestRoad3D */}
      <Card className="py-5">
        <CardHeader className="px-5 pb-3">
          <CardTitle className="text-sm font-medium">
            Instructor Skill Handover
          </CardTitle>
          <CardDescription className="text-xs">
            Latest ratings from Anjali Menon · Read-only snapshot
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 px-5">
          <Suspense
            fallback={<Skeleton className="h-[265px] w-full rounded-lg" />}
          >
            <LearnerProgress3D progressData={progressData} />
          </Suspense>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {PARENT_SKILLS.map((s) => (
              <div
                key={s.name}
                className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs"
              >
                <span className="font-medium">{s.name}</span>
                <Badge variant={s.variant}>{s.label}</Badge>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            <strong className="text-foreground">Latest handover note:</strong>{' '}
            Good mirror checks and smooth reverse bay entry. Next session will
            focus on clutch bite-point hold for hill starts.
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 3. RTO Milestone Card (Read-Only) */}
        <Card className="py-5">
          <CardHeader className="px-5 pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <FileCheck2 className="size-4 text-muted-foreground" />
              RTO Milestone Status
            </CardTitle>
            <CardDescription className="text-xs">
              Learner licence &amp; test eligibility countdown
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {RTO_STEPS.map((step, idx) => (
                <div key={step} className="flex items-center gap-1.5">
                  <Badge
                    variant={
                      idx < 2 ? 'success' : idx === 2 ? 'warning' : 'outline'
                    }
                  >
                    {step}
                  </Badge>
                  {idx < RTO_STEPS.length - 1 && (
                    <span className="text-muted-foreground">→</span>
                  )}
                </div>
              ))}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-md border border-border p-3">
                <p className="inline-flex items-center gap-1 text-muted-foreground">
                  <Clock className="size-3" />
                  30-Day Earliest Test
                </p>
                <p className="mt-1 font-semibold tabular-nums">
                  Eligible in 8 days
                </p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-muted-foreground">6-Month LL Expiry</p>
                <p className="mt-1 font-semibold tabular-nums">
                  Valid 158 more days
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Car className="size-3.5" />
                Assigned Test-Day Car
              </span>
              <span className="font-mono font-medium">
                KA-03-DS-4410 (Swift)
              </span>
            </div>
          </CardContent>
        </Card>

        {/* 4. Fee & GST Bill Card (Read-Only) */}
        <Card className="py-5">
          <CardHeader className="px-5 pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <IndianRupee className="size-4 text-muted-foreground" />
              Fee &amp; GST Bill
            </CardTitle>
            <CardDescription className="text-xs">
              School fee + GST separated from govt RTO pass-through fee
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-5 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-border p-3">
                <p className="text-muted-foreground">Course Total</p>
                <p className="mt-1 text-base font-semibold tabular-nums">
                  ₹7,500
                </p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-muted-foreground">Paid</p>
                <p className="mt-1 text-base font-semibold text-status-ready-foreground tabular-nums">
                  ₹5,000
                </p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-muted-foreground">Pending</p>
                <p className="mt-1 text-base font-semibold text-status-warning-foreground tabular-nums">
                  ₹2,500
                </p>
              </div>
            </div>

            <Button
              size="sm"
              className="w-full"
              disabled={!latestInvoice}
              onClick={() => latestInvoice && setInvoiceTx(latestInvoice)}
            >
              <FileText className="size-3.5" />
              View GST Invoice
            </Button>
          </CardContent>
        </Card>
      </div>

      <GstInvoiceDialog
        transaction={invoiceTx}
        onOpenChange={(open) => {
          if (!open) setInvoiceTx(null)
        }}
      />
    </div>
  )
}

export function RoleDashboardPage() {
  const { role, user } = useRole()
  const config = ROLE_CONFIG[role]
  const modules = ROLE_NAVIGATION[role].slice(1)
  const { data: learners = [] } = useLearners()
  const { data: licences = [] } = useLicences()
  const [trackType, setTrackType] = useState<'car' | 'scooter'>('car')
  const [ownerRange, setOwnerRange] = useState<OwnerRange>('month')

  const activeLearner = learners[0]
  const activeLicence = activeLearner
    ? licences.find((l) => l.learnerId === activeLearner.id)
    : undefined
  const learnerProgressData = activeLearner
    ? {
        ...buildLearnerProgress3DData(activeLearner, activeLicence),
        vehicleKind: trackType,
      }
    : {
        vehicleKind: trackType,
        totalLessons: 20,
        lessonsRemaining: 8,
        skillScores:
          trackType === 'scooter'
            ? { Balance: 4.1, Braking: 3.5, 'Figure-8': 2.8, 'Road Signs': 4.4 }
            : {
                Steering: 4.5,
                'Clutch & Brake': 3.4,
                'Hill Start': 2.6,
                'Reverse Parking': 4.2,
              },
        theoryTestPassed: true,
        licenceStage: 'waiting_30_days' as const,
        testVehicleReg:
          trackType === 'car' ? 'KA-03-DS-4410' : 'KA-05-DS-1108',
        daysUntilEligible: 8,
      }

  if (role === 'parent') {
    return <ParentReadOnlyView />
  }

  const handleExportSummary = () => {
    const data = OWNER_STATS[ownerRange]
    const lines = [
      'Category,Value',
      ...data.courses.map((c) => `"${c.name}","${c.revenue}"`),
      `"Pending Dues","${data.pendingDues}"`,
      `"Fleet Running Costs","${data.fleetCost}"`,
      `"First-Try RTO Pass Rate","${data.passRate}"`,
      `"Enquiry Conversion","${data.conversion}"`,
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `firstgear-summary-${ownerRange}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (role === 'owner') {
    const stats = OWNER_STATS[ownerRange]
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Track revenue, fleet costs, and RTO pass-rate KPIs at a glance.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-border bg-card p-0.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: 'This Week' },
                  { id: 'month', label: 'This Month' },
                ] as const
              ).map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setOwnerRange(id)}
                  className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                    ownerRange === id
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <Button size="sm" variant="outline" onClick={handleExportSummary}>
              <Download className="size-3.5" />
              Export Monthly Summary
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="py-5">
            <CardHeader className="px-5 pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-sm font-medium">
                  <IndianRupee className="size-4 text-muted-foreground" />
                  1. Revenue by Course &amp; Pending Dues
                </CardTitle>
                <Badge variant="warning" className="tabular-nums">
                  Due: {stats.pendingDues}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Breakdown across FirstGear&apos;s 4 active courses
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 px-5">
              {stats.courses.map((course) => (
                <div
                  key={course.name}
                  className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"
                >
                  <span>{course.name}</span>
                  <span className="font-semibold tabular-nums">
                    {course.revenue}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="py-5">
            <CardHeader className="px-5 pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-sm font-medium">
                  <Wrench className="size-4 text-muted-foreground" />
                  2. Fleet Running Costs &amp; Breakdowns
                </CardTitle>
                <Badge variant="destructive">{stats.breakdowns}</Badge>
              </div>
              <CardDescription className="text-xs">
                Fuel, servicing, tyres, and active maintenance alerts
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 px-5">
              <div className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">Total Fleet Cost</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {stats.fleetCost}
                </p>
              </div>
              <div className="flex items-center justify-between rounded-md border border-status-warning-border bg-status-warning-muted px-3 py-2 text-xs text-status-warning-foreground">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="size-3.5" />
                  Car 6 &amp; Car 12 flagged under maintenance
                </span>
                <Link to="/office/vehicles" className="underline">
                  Inspect
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card className="py-5 lg:col-span-2">
            <CardHeader className="px-5 pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <Award className="size-4 text-muted-foreground" />
                3. First-Try RTO Pass Rate &amp; Enquiry Conversion
              </CardTitle>
              <CardDescription className="text-xs">
                Outcome quality and sales funnel efficiency
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 px-5 sm:grid-cols-2">
              <div className="rounded-md border border-border p-4">
                <p className="text-xs text-muted-foreground">
                  First-Try RTO Pass Rate
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {stats.passRate}
                </p>
              </div>
              <div className="rounded-md border border-border p-4">
                <p className="text-xs text-muted-foreground">
                  Enquiry-to-Learner Conversion
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {stats.conversion}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  // Learner Guided Journey View
  return (
    <div className="space-y-6">
      <Card className="py-5">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 px-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">Your Journey</Badge>
              <Badge variant="outline" className="gap-1 font-mono text-[11px]">
                <Car className="size-3" />
                RTO Test Car: KA-03-DS-4410
              </Badge>
            </div>
            <h2 className="text-lg font-semibold">
              {user.name} ·{' '}
              <span className="tabular-nums text-muted-foreground">
                Lesson 12 of 20 · 8 remaining
              </span>
            </h2>
            <p className="text-xs text-muted-foreground">
              {config.description}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" asChild>
              <Link to="/office/schedule">
                <Calendar className="size-3.5" />
                Book / Reschedule Next Lesson
              </Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/learner/practice-tests">
                <BookOpen className="size-3.5" />
                Practice Road-Signs Test
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="py-5">
        <CardHeader className="px-5 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-medium">
                Meet Your Test Car · 30-Day Road to RTO
              </CardTitle>
              <CardDescription className="text-xs">
                Roadside markers reflect your latest instructor skill scores
              </CardDescription>
            </div>
            <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
              {(['car', 'scooter'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTrackType(t)}
                  className={`rounded px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    trackType === t
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t === 'car' ? 'Car' : 'Scooter'}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="px-5">
          <Suspense
            fallback={<Skeleton className="h-[265px] w-full rounded-lg" />}
          >
            <LearnerProgress3D progressData={learnerProgressData} />
          </Suspense>
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {config.label} Modules ({modules.length})
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((mod) => {
            const Icon = mod.icon
            return (
              <Link key={mod.path} to={mod.path} className="group block">
                <Card className="h-full gap-3 py-4 transition-colors hover:border-primary/40">
                  <CardHeader className="px-4 pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex size-8 items-center justify-center rounded-md bg-muted text-foreground">
                        <Icon className="size-4" />
                      </div>
                      {mod.badge && <Badge variant="secondary">{mod.badge}</Badge>}
                    </div>
                    <CardTitle className="mt-2 flex items-center justify-between text-sm">
                      <span>{mod.title}</span>
                      <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {mod.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}

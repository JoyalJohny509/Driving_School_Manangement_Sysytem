import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Star,
  Target,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useLearnerDashboard } from '../hooks/useLearnerQueries'
import type { LearnerSkillArea } from '../types'

interface NormalizedSkill {
  label: string
  score: number
  percent: number
  tip: string
  tier: 'mastered' | 'developing' | 'needs_practice'
}

const TIER_META: Record<
  NormalizedSkill['tier'],
  {
    label: string
    barColor: string
    badgeVariant: 'success' | 'warning' | 'destructive'
    textClass: string
    cardClass: string
  }
> = {
  mastered: {
    label: 'Mastered',
    barColor: '#10b981',
    badgeVariant: 'success',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    cardClass: 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20',
  },
  developing: {
    label: 'Developing',
    barColor: '#f59e0b',
    badgeVariant: 'warning',
    textClass: 'text-amber-700 dark:text-amber-400',
    cardClass: 'border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20',
  },
  needs_practice: {
    label: 'Needs Practice',
    barColor: '#ef4444',
    badgeVariant: 'destructive',
    textClass: 'text-red-700 dark:text-red-400',
    cardClass: 'border-red-200 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20',
  },
}

function normalizeSkill(raw: LearnerSkillArea, index: number): NormalizedSkill {
  const label = (raw.area || raw.name || `Skill ${index + 1}`).trim()
  const score = Math.max(0, Math.min(5, Number(raw.score) || 0))
  const percent = Math.round((score / 5) * 100)
  const tier: NormalizedSkill['tier'] =
    score >= 4 ? 'mastered' : score >= 3 ? 'developing' : 'needs_practice'
  const tip =
    raw.tip ||
    raw.feedback ||
    (tier === 'mastered'
      ? 'Consistent control across recent drives.'
      : tier === 'developing'
        ? 'Practice once more in your next practical session.'
        : 'Priority focus area before booking your RTO driving test.')
  return { label, score, percent, tip, tier }
}

function formatSkillLabel(label: string): string {
  return label
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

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

  const skills = skillAreas
    .map((raw, idx) => {
      const norm = normalizeSkill(raw, idx)
      return { ...norm, label: formatSkillLabel(norm.label) }
    })
    .sort((a, b) => a.score - b.score)

  const avgScore =
    skills.length > 0
      ? skills.reduce((sum, s) => sum + s.score, 0) / skills.length
      : 0
  const readinessPct = Math.round((avgScore / 5) * 100)
  const masteredCount = skills.filter((s) => s.tier === 'mastered').length
  const developingCount = skills.filter((s) => s.tier === 'developing').length
  const needsPracticeCount = skills.filter(
    (s) => s.tier === 'needs_practice'
  ).length
  const focusAreas = skills.filter((s) => s.score < 4)

  const chartData = [...skills]
    .sort((a, b) => b.score - a.score)
    .map((s) => ({
      name: s.label,
      score: Number(s.score.toFixed(1)),
      tier: s.tier,
      tip: s.tip,
    }))

  const lessonPct =
    learner.totalLessons > 0
      ? Math.round((learner.completedLessons / learner.totalLessons) * 100)
      : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Learning Progress &amp; Skill Matrix
          </h2>
          <p className="text-sm text-muted-foreground">
            {learner.enrolledCourse} {'\u00b7'} {learner.completedLessons} of{' '}
            {learner.totalLessons} lessons completed ({lessonPct}%)
          </p>
        </div>
        <Button size="sm" asChild>
          <Link to="/learner/lessons">
            <Calendar className="size-4" />
            Schedule Practice Session
          </Link>
        </Button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Test Readiness
              </span>
              <Target className="size-4 text-primary" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {skills.length > 0 ? `${readinessPct}%` : '\u2014'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {skills.length > 0
                ? `Avg ${avgScore.toFixed(1)} / 5.0 (target 4.0+)`
                : 'No evaluations yet'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Mastered (4.0+)
              </span>
              <CheckCircle2 className="size-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {masteredCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Ready for RTO test
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Developing (3.0{'\u2013'}3.9)
              </span>
              <TrendingUp className="size-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
              {developingCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              1{'\u2013'}2 sessions to master
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Needs Practice (&lt;3.0)
              </span>
              <AlertCircle className="size-4 text-red-500" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-red-700 dark:text-red-400">
              {needsPracticeCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Priority focus areas
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Infographic Chart + Focus Areas */}
      {skills.length === 0 ? (
        <EmptyState
          title="No skill evaluations yet"
          description="After your instructor submits feedback on a completed lesson, your skill chart and readiness score will appear here."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Horizontal Bar Chart */}
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Driving Skill Breakdown
                  </CardTitle>
                  <CardDescription>
                    Compare each skill against the 4.0 / 5.0 test-ready target
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-emerald-500" />
                    Mastered
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-amber-500" />
                    Developing
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-red-500" />
                    Needs Practice
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div
                style={{ height: Math.max(220, chartData.length * 46 + 40) }}
                className="w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 8, right: 28, left: 12, bottom: 8 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke="hsl(var(--border))"
                    />
                    <XAxis
                      type="number"
                      domain={[0, 5]}
                      ticks={[0, 1, 2, 3, 4, 5]}
                      tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={140}
                      tick={{ fontSize: 12, fill: 'hsl(var(--foreground))' }}
                    />
                    <Tooltip
                      cursor={{ fill: 'hsl(var(--muted))', opacity: 0.45 }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const d = payload[0].payload as (typeof chartData)[number]
                        const meta = TIER_META[d.tier]
                        return (
                          <div className="max-w-xs rounded-lg border border-border bg-card p-3 text-xs shadow-md">
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-semibold text-foreground">
                                {d.name}
                              </span>
                              <Badge variant={meta.badgeVariant}>
                                {meta.label}
                              </Badge>
                            </div>
                            <p className="mt-1 font-medium tabular-nums text-foreground">
                              {d.score.toFixed(1)} / 5.0 ({Math.round((d.score / 5) * 100)}%)
                            </p>
                            <p className="mt-1 text-muted-foreground">{d.tip}</p>
                          </div>
                        )
                      }}
                    />
                    <ReferenceLine
                      x={4}
                      stroke="#10b981"
                      strokeDasharray="4 4"
                      label={{
                        value: 'Target 4.0',
                        position: 'top',
                        fill: '#059669',
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={22}>
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={TIER_META[entry.tier].barColor}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Detailed Segmented Skill Meters */}
              <div className="grid gap-3 sm:grid-cols-2">
                {skills.map((item) => {
                  const meta = TIER_META[item.tier]
                  const filledSteps = Math.round(item.score)
                  return (
                    <div
                      key={item.label}
                      className="rounded-lg border border-border bg-background/60 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {item.label}
                        </span>
                        <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                      </div>

                      <div className="mt-2.5 flex items-center gap-2">
                        <div
                          className="flex flex-1 gap-1"
                          aria-label={`${item.score.toFixed(1)} out of 5`}
                        >
                          {[1, 2, 3, 4, 5].map((step) => (
                            <span
                              key={step}
                              className="h-2.5 flex-1 rounded-sm transition-colors"
                              style={{
                                backgroundColor:
                                  step <= filledSteps
                                    ? meta.barColor
                                    : 'hsl(var(--muted))',
                              }}
                            />
                          ))}
                        </div>
                        <span className="w-16 text-right text-xs font-semibold tabular-nums text-foreground">
                          {item.score.toFixed(1)} / 5
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {item.tip}
                      </p>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Actionable Focus Areas */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Priority Focus Areas</CardTitle>
              <CardDescription>
                Ranked lowest-first so you know what to practise next
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {focusAreas.length === 0 ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  <span>
                    All evaluated skills meet the 4.0/5.0 test-ready target. You
                    are on track for your RTO driving test!
                  </span>
                </div>
              ) : (
                focusAreas.map((item) => {
                  const meta = TIER_META[item.tier]
                  const gap = Math.max(0, 4 - item.score)
                  return (
                    <div
                      key={item.label}
                      className={`rounded-lg border p-3.5 text-xs ${meta.cardClass}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-sm font-semibold ${meta.textClass}`}
                        >
                          <AlertCircle className="size-3.5 shrink-0" />
                          {item.label}
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">
                          {item.score.toFixed(1)}/5
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {item.tip}
                      </p>
                      <p className="mt-1.5 text-[11px] font-medium text-foreground/80 tabular-nums">
                        +{gap.toFixed(1)} needed to reach 4.0 target
                      </p>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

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
                      <span className="text-sm font-semibold">
                        {lesson.date}
                      </span>
                      <Badge variant="outline">{lesson.timeSlot}</Badge>
                      <Badge variant="success">Completed</Badge>
                    </div>
                    <p className="text-muted-foreground">
                      Instructor: {lesson.instructorName} {'\u00b7'} Vehicle:{' '}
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

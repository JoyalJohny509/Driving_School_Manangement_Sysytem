import { Calendar, CheckCircle2, FileCheck2, IndianRupee, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export interface PublicProgressSnapshot {
  learner: {
    full_name: string
    guardian_name: string | null
    docs_complete: boolean
    progress_code: string | null
  }
  course: {
    name: string
    vehicle_kind: string
    total_lessons: number
    completed_lessons: number
    lessons_remaining: number
    status: string
  }
  skills: Record<string, number>
  latest_note: {
    note: string
    rating: number | null
    instructor_name: string
    date: string
  } | null
  upcoming_lessons: Array<{
    date: string
    start_time: string
    end_time: string
    instructor_name: string
    vehicle_reg: string
    home_pickup: boolean
    status: string
  }>
  licence: {
    stage: string
    ll_number: string | null
    ll_issued_date: string | null
    earliest_test_date: string | null
    ll_expiry_date: string | null
    test_date: string | null
    test_vehicle_reg: string | null
    attempt_count: number
    days_until_eligible: number | null
  } | null
  theory_test: {
    score: number
    total_questions: number
    passed_readiness: boolean
    attempted_at: string
  } | null
  fees: {
    school_fee: number
    gst_amount: number
    rto_fee: number
    total_fee: number
    paid_amount: number
    pending_amount: number
  }
}

export function ProgressSnapshotView({ data }: { data: PublicProgressSnapshot }) {
  const pct =
    data.course.total_lessons > 0
      ? Math.round((data.course.completed_lessons / data.course.total_lessons) * 100)
      : 0
  const skillEntries = Object.entries(data.skills)

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-xl">{data.learner.full_name}</CardTitle>
              <CardDescription>
                {data.course.name}
                {data.learner.guardian_name ? ` · Guardian: ${data.learner.guardian_name}` : ''}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {data.learner.progress_code && (
                <Badge variant="outline" className="font-mono">{data.learner.progress_code}</Badge>
              )}
              <Badge variant={data.learner.docs_complete ? 'success' : 'warning'}>
                {data.learner.docs_complete ? 'KYC Complete' : 'KYC Pending'}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium tabular-nums">
              {data.course.completed_lessons} / {data.course.total_lessons} lessons completed ({pct}%)
            </span>
            <span className="text-muted-foreground tabular-nums">
              {data.course.lessons_remaining} remaining
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-emerald-600" />
              Skills &amp; Handover Note
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {skillEntries.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {skillEntries.map(([skill, score]) => (
                  <Badge key={skill} variant={score >= 4 ? 'success' : score === 3 ? 'warning' : 'destructive'}>
                    {skill}: {score}/5
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No skill ratings recorded yet.</p>
            )}
            {data.latest_note && (
              <div className="rounded-lg border bg-muted/40 p-3 text-xs">
                <p className="text-foreground">{data.latest_note.note}</p>
                <p className="mt-1.5 text-muted-foreground">
                  — {data.latest_note.instructor_name} · {data.latest_note.date}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="size-4" />
              RTO Licence &amp; Mock Test
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {data.licence ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Stage</span>
                  <Badge variant={data.licence.stage === 'passed' ? 'success' : 'secondary'}>
                    {data.licence.stage.replace(/_/g, ' ')}
                  </Badge>
                </div>
                {data.licence.ll_number && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">LL Number</span>
                    <span className="font-mono text-xs">{data.licence.ll_number}</span>
                  </div>
                )}
                {data.licence.days_until_eligible !== null && data.licence.stage !== 'passed' && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">30-Day Wait</span>
                    <span className="tabular-nums font-medium">
                      {data.licence.days_until_eligible === 0
                        ? 'Eligible now'
                        : `${data.licence.days_until_eligible} days left`}
                    </span>
                  </div>
                )}
                {data.licence.test_date && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Test Date</span>
                    <span className="tabular-nums">{data.licence.test_date}</span>
                  </div>
                )}
                {data.licence.test_vehicle_reg && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Test Vehicle</span>
                    <span className="font-mono text-xs">{data.licence.test_vehicle_reg}</span>
                  </div>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">Licence tracking not started yet.</p>
            )}
            {data.theory_test && (
              <div className="flex items-center justify-between border-t pt-2.5">
                <span className="text-muted-foreground">Latest Mock Test</span>
                <span className="inline-flex items-center gap-1 tabular-nums font-medium">
                  <CheckCircle2 className={`size-3.5 ${data.theory_test.passed_readiness ? 'text-emerald-600' : 'text-amber-500'}`} />
                  {data.theory_test.score}/{data.theory_test.total_questions}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar className="size-4" />
              Upcoming Lessons
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.upcoming_lessons.length > 0 ? (
              <div className="space-y-2.5">
                {data.upcoming_lessons.map((l, idx) => (
                  <div key={`${l.date}-${l.start_time}-${idx}`} className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
                    <div>
                      <p className="font-medium tabular-nums">{l.date} · {l.start_time}–{l.end_time}</p>
                      <p className="text-muted-foreground">{l.instructor_name} · {l.vehicle_reg}</p>
                    </div>
                    {l.home_pickup && <Badge variant="secondary">Home Pickup</Badge>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No upcoming lessons scheduled.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <IndianRupee className="size-4" />
              Fee Summary (incl. GST)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">School Fee</span><span className="tabular-nums">₹{data.fees.school_fee.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">GST (18%)</span><span className="tabular-nums">₹{data.fees.gst_amount.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Govt RTO Fee (exempt)</span><span className="tabular-nums">₹{data.fees.rto_fee.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between border-t pt-2 font-medium"><span>Total Fee</span><span className="tabular-nums">₹{data.fees.total_fee.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Paid</span><span className="tabular-nums">₹{data.fees.paid_amount.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between font-semibold">
              <span>Balance Due</span>
              <span className={`tabular-nums ${data.fees.pending_amount > 0 ? 'text-amber-600' : 'text-emerald-700'}`}>
                ₹{data.fees.pending_amount.toLocaleString('en-IN')}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

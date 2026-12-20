import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react'
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import {
  usePracticeQuestions,
  useSubmitPracticeTest,
  useTestAttempts,
} from '../hooks/useLearnerQueries'
import {
  DEFAULT_PASSING_PERCENT,
  TEST_DURATION_SECONDS,
  THEORY_CATEGORY_LABELS,
  type PracticeTestAttempt,
} from '../types'

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function PracticeTestsPage() {
  const {
    data: questions,
    isLoading: qLoading,
    isError: qError,
    error: qErrorObj,
    refetch: refetchQ,
  } = usePracticeQuestions()
  const { data: attempts = [] } = useTestAttempts()
  const submitTest = useSubmitPracticeTest()

  const [mode, setMode] = useState<'intro' | 'active' | 'result'>('intro')
  const [passingPercent, setPassingPercent] = useState(DEFAULT_PASSING_PERCENT)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [secondsLeft, setSecondsLeft] = useState(TEST_DURATION_SECONDS)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [latestResult, setLatestResult] = useState<PracticeTestAttempt | null>(
    null
  )

  const handleFinalSubmit = useCallback(async () => {
    setConfirmOpen(false)
    const used = Math.max(1, TEST_DURATION_SECONDS - secondsLeft)
    const result = await submitTest.mutateAsync({
      answers,
      passingPercent,
      durationSecondsUsed: used,
    })
    setLatestResult(result)
    setMode('result')
  }, [answers, passingPercent, secondsLeft, submitTest])

  const submitRef = useRef(handleFinalSubmit)
  useEffect(() => {
    submitRef.current = handleFinalSubmit
  }, [handleFinalSubmit])

  useEffect(() => {
    if (mode !== 'active') return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          queueMicrotask(() => {
            void submitRef.current()
          })
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [mode])

  const startTest = () => {
    setAnswers({})
    setCurrentIndex(0)
    setSecondsLeft(TEST_DURATION_SECONDS)
    setLatestResult(null)
    setMode('active')
  }

  if (qLoading) {
    return <LoadingState rows={4} />
  }

  if (qError || !questions) {
    return (
      <ErrorState
        title="Unable to load practice test"
        message="Could not fetch theory questions. Please retry."
        error={qErrorObj}
        onRetry={() => void refetchQ()}
      />
    )
  }

  if (questions.length === 0) {
    return (
      <EmptyState
        title="No practice questions available yet"
        description="No practice questions available in the database yet."
      />
    )
  }

  const currentQuestion = questions[currentIndex]
  const answeredCount = Object.keys(answers).length
  const progressPct = Math.round(((currentIndex + 1) / questions.length) * 100)

  return (
    <div className="space-y-6">
      {/* Intro Mode */}
      {mode === 'intro' && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>RTO Theory Practice Test</CardTitle>
              <CardDescription>
                {questions.length} multiple-choice questions covering Indian road
                signs, traffic rules, road safety, driving signals, and general
                driving knowledge.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-lg border p-3 text-sm">
                  <p className="text-xs text-muted-foreground">Questions</p>
                  <p className="text-lg font-bold">{questions.length} MCQs</p>
                </div>
                <div className="rounded-lg border p-3 text-sm">
                  <p className="text-xs text-muted-foreground">Time Limit</p>
                  <p className="text-lg font-bold">10 Minutes</p>
                </div>
                <div className="rounded-lg border p-3 text-sm">
                  <Label htmlFor="pass-pct" className="text-xs text-muted-foreground">
                    Configurable Passing %
                  </Label>
                  <Input
                    id="pass-pct"
                    type="number"
                    min={40}
                    max={100}
                    value={passingPercent}
                    onChange={(e) => setPassingPercent(Number(e.target.value))}
                    className="mt-1 h-8 w-24 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldAlert className="size-3.5" />
                  Backend validates final official test scoring and eligibility.
                </p>
                <Button onClick={startTest}>
                  <Play className="size-4" />
                  Start Practice Test
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Previous Attempts */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Previous Test Attempts &amp; Scores
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {attempts.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  No practice attempts recorded yet.
                </p>
              ) : (
                attempts.map((att) => (
                  <div
                    key={att.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold">
                        {att.scorePercent}% — {att.correctCount}/
                        {att.totalQuestions} correct
                      </p>
                      <p className="text-muted-foreground">
                        {new Date(att.submittedAt).toLocaleString()} · Time:{' '}
                        {formatTimer(att.durationSecondsUsed)} · Pass mark:{' '}
                        {att.passingPercent}%
                      </p>
                    </div>
                    <Badge variant={att.passed ? 'success' : 'destructive'}>
                      {att.passed ? 'Passed' : 'Failed'}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Active Test Mode (One Question at a Time) */}
      {mode === 'active' && currentQuestion && (
        <div className="space-y-4">
          {/* Timer & Progress Bar */}
          <Card className="py-4">
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">
                    Question {currentIndex + 1} of {questions.length}
                  </Badge>
                  <Badge variant="outline">
                    {THEORY_CATEGORY_LABELS[currentQuestion.category] ?? currentQuestion.category}
                  </Badge>
                </div>
                <Badge
                  variant={secondsLeft < 60 ? 'destructive' : 'warning'}
                  className="gap-1.5 font-mono text-xs"
                >
                  <Clock className="size-3.5" />
                  {formatTimer(secondsLeft)}
                </Badge>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </CardContent>
          </Card>

          {/* Question Card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base leading-relaxed sm:text-lg">
                {currentQuestion.question}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {currentQuestion.options.map((opt, idx) => {
                const isSelected = answers[currentQuestion.id] === idx
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQuestion.id]: idx,
                      }))
                    }
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border p-3.5 text-left text-sm transition-colors',
                      isSelected
                        ? 'border-primary bg-primary/10 font-medium text-primary'
                        : 'hover:bg-muted/60'
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                        isSelected
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-muted-foreground/30'
                      )}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt}</span>
                  </button>
                )
              })}

              {/* Navigation Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="size-4" />
                  Previous
                </Button>

                <div className="flex flex-wrap gap-1.5">
                  {questions.map((q, idx) => {
                    const answered = answers[q.id] !== undefined
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        className={cn(
                          'size-7 rounded text-xs font-semibold transition-colors',
                          idx === currentIndex
                            ? 'bg-primary text-primary-foreground'
                            : answered
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-muted text-muted-foreground'
                        )}
                      >
                        {idx + 1}
                      </button>
                    )
                  })}
                </div>

                {currentIndex < questions.length - 1 ? (
                  <Button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((i) =>
                        Math.min(questions.length - 1, i + 1)
                      )
                    }
                  >
                    Next
                    <ChevronRight className="size-4" />
                  </Button>
                ) : (
                  <Button type="button" onClick={() => setConfirmOpen(true)}>
                    Submit Test
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirmOpen(true)}
            >
              Finish &amp; Submit ({answeredCount}/{questions.length} answered)
            </Button>
          </div>
        </div>
      )}

      {/* Results & Explanations Mode */}
      {mode === 'result' && latestResult && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-xl">
                    {latestResult.passed ? (
                      <>
                        <CheckCircle2 className="size-6 text-emerald-600" />
                        <span>Congratulations! You Passed</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="size-6 text-destructive" />
                        <span>Needs More Practice</span>
                      </>
                    )}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Passing benchmark: {latestResult.passingPercent}% · Time
                    used: {formatTimer(latestResult.durationSecondsUsed)}
                  </CardDescription>
                </div>
                <Button onClick={startTest}>
                  <RotateCcw className="size-4" />
                  Retake Test
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Score</p>
                <p className="text-2xl font-bold">
                  {latestResult.scorePercent}%
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Total Questions</p>
                <p className="text-2xl font-bold">
                  {latestResult.totalQuestions}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Correct</p>
                <p className="text-2xl font-bold text-emerald-600">
                  {latestResult.correctCount}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Incorrect</p>
                <p className="text-2xl font-bold text-destructive">
                  {latestResult.incorrectCount}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Answer Review */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Answer Key &amp; Explanations
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {questions.map((q, idx) => {
                const picked = latestResult.answers[q.id]
                const isCorrect = picked === q.correctIndex
                return (
                  <div key={q.id} className="space-y-2 rounded-lg border p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        Q{idx + 1}. {q.question}
                      </span>
                      <Badge variant={isCorrect ? 'success' : 'destructive'}>
                        {isCorrect ? 'Correct' : 'Incorrect'}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      Your answer:{' '}
                      <strong>
                        {picked !== undefined
                          ? q.options[picked]
                          : 'Not answered'}
                      </strong>
                    </p>
                    <p className="text-emerald-700 dark:text-emerald-400">
                      Correct answer:{' '}
                      <strong>{q.options[q.correctIndex]}</strong>
                    </p>
                    {q.explanation ? (
                      <p className="rounded bg-muted/50 p-2 text-muted-foreground">
                        {q.explanation}
                      </p>
                    ) : null}
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Submit Practice Test?</DialogTitle>
            <DialogDescription>
              You have answered {answeredCount} out of {questions.length}{' '}
              questions.
              {answeredCount < questions.length &&
                ` ${questions.length - answeredCount} question(s) are unanswered.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Continue Test
            </Button>
            <Button
              onClick={() => void handleFinalSubmit()}
              disabled={submitTest.isPending}
            >
              {submitTest.isPending ? 'Submitting...' : 'Confirm & Submit'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}


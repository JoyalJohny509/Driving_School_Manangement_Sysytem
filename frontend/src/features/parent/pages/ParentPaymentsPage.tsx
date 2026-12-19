import { ErrorState, LoadingState } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { useLearnerDashboard } from '@/features/learner/hooks/useLearnerQueries'

export function ParentPaymentsPage() {
  const { data, isLoading, isError, refetch } = useLearnerDashboard()

  if (isLoading) return <LoadingState rows={4} />
  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load payments"
        message="Could not fetch linked learner's payment summary."
        onRetry={() => void refetch()}
      />
    )
  }

  const { learner, enrollment, payments } = data
  const totalFee = enrollment?.totalFee ?? 8500
  const paidAmount = enrollment?.paidAmount ?? 6000
  const balance = enrollment?.balance ?? learner.pendingAmount

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Payments &amp; Invoices — {learner.fullName}
        </h2>
        <p className="text-sm text-muted-foreground">
          Course fee summary, installment history, and remaining dues.
        </p>
      </div>

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="text-base">Fee Summary</CardTitle>
          <CardDescription>{learner.enrolledCourse}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Total Course Fee</span>
            <span className="font-medium">
              ₹{totalFee.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
            <span>Paid Amount</span>
            <span>₹{paidAmount.toLocaleString('en-IN')}</span>
          </div>
          <Separator />
          <div className="flex justify-between font-bold">
            <span>Outstanding Balance</span>
            <span className="text-amber-700 dark:text-amber-400">
              ₹{balance.toLocaleString('en-IN')}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Installment History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {payments.map((tx) => (
            <div
              key={tx.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
            >
              <div>
                <p className="font-mono font-semibold">{tx.invoiceNumber}</p>
                <p className="text-muted-foreground">
                  {tx.paymentDate} · {tx.paymentMode.toUpperCase()} · Ref:{' '}
                  {tx.transactionRef}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold">
                  ₹{tx.amount.toLocaleString('en-IN')}
                </p>
                <Badge variant={tx.status === 'completed' ? 'success' : 'warning'}>
                  {tx.status}
                </Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}


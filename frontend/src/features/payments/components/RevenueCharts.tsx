import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { LearnerFeeSummary, PaymentTransaction } from '../types'

interface RevenueChartsProps {
  payments: PaymentTransaction[]
  summaries: LearnerFeeSummary[]
}

const MODE_COLORS = ['#2A2D32', '#F2B705', '#1E8E5A', '#D32F2F']

const MODE_LABELS: Record<string, string> = {
  upi: 'UPI',
  card: 'Card',
  cash: 'Cash',
  bank_transfer: 'Bank Transfer',
}

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  borderColor: '#DCDCD5',
  borderRadius: '10px',
  color: '#2A2D32',
  fontSize: '12px',
}

export function RevenueCharts({ payments, summaries }: RevenueChartsProps) {
  const feeChartData = summaries.map((s) => ({
    name: s.learnerName.split(' ')[0],
    Collected: s.paidAmount,
    Pending: s.remainingBalance,
  }))

  const modeTotals = payments.reduce<Record<string, number>>((acc, tx) => {
    const label = MODE_LABELS[tx.paymentMode] ?? tx.paymentMode
    acc[label] = (acc[label] ?? 0) + tx.amount
    return acc
  }, {})

  const modeChartData = Object.entries(modeTotals).map(([name, value]) => ({
    name,
    value,
  }))

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Fee Collection vs Pending Balance
          </CardTitle>
          <CardDescription>
            Collected and outstanding fee breakdown per enrolled learner
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={feeChartData}>
              <CartesianGrid
                stroke="#DCDCD5"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis dataKey="name" fontSize={12} stroke="#5A606A" />
              <YAxis fontSize={12} stroke="#5A606A" />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend />
              <Bar dataKey="Collected" fill="#1E8E5A" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Pending" fill="#F2B705" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payment Mode Breakdown</CardTitle>
          <CardDescription>
            Total collected revenue across payment methods
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={modeChartData}
                dataKey="value"
                nameKey="name"
                innerRadius={52}
                outerRadius={84}
                paddingAngle={3}
              >
                {modeChartData.map((_, idx) => (
                  <Cell
                    key={idx}
                    fill={MODE_COLORS[idx % MODE_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  )
}

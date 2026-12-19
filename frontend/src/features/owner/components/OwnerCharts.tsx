import {
  Area,
  AreaChart,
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
import type {
  CourseRevenuePoint,
  InstructorPerformanceItem,
  MonthlyRevenuePoint,
  VehicleUtilizationItem,
} from '../types'

const CHART_COLORS = ['#2A2D32', '#F2B705', '#1E8E5A', '#D32F2F', '#5A606A']

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  borderColor: '#DCDCD5',
  borderRadius: '10px',
  color: '#2A2D32',
  fontSize: '12px',
}

export function RevenueTrendChart({
  data,
}: {
  data: MonthlyRevenuePoint[]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Monthly Revenue Trends</CardTitle>
        <CardDescription>
          Current period vs prior-year monthly revenue comparison (₹)
        </CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <CartesianGrid
              stroke="#DCDCD5"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis dataKey="month" fontSize={12} stroke="#5A606A" />
            <YAxis fontSize={12} stroke="#5A606A" />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend />
            <Area
              type="monotone"
              dataKey="revenue"
              name="Current Revenue"
              stroke="#1E8E5A"
              fill="#1E8E5A"
              fillOpacity={0.22}
            />
            <Area
              type="monotone"
              dataKey="previousYearRevenue"
              name="Prior Year"
              stroke="#2A2D32"
              fill="#2A2D32"
              fillOpacity={0.12}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

export function EnrollmentTrendChart({
  data,
}: {
  data: MonthlyRevenuePoint[]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Monthly Enrollment Trends</CardTitle>
        <CardDescription>New learner registrations by month</CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid
              stroke="#DCDCD5"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis dataKey="month" fontSize={12} stroke="#5A606A" />
            <YAxis fontSize={12} stroke="#5A606A" allowDecimals={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Bar
              dataKey="enrollments"
              name="New Enrollments"
              fill="#F2B705"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

export function CourseDistributionChart({
  data,
}: {
  data: CourseRevenuePoint[]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Course Distribution</CardTitle>
        <CardDescription>Learners enrolled per course</CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="learners"
              nameKey="courseName"
              innerRadius={48}
              outerRadius={80}
              paddingAngle={3}
            >
              {data.map((_, idx) => (
                <Cell
                  key={idx}
                  fill={CHART_COLORS[idx % CHART_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

export function InstructorPerformanceChart({
  data,
}: {
  data: InstructorPerformanceItem[]
}) {
  const chartData = data.map((i) => ({
    name: i.name.split(' ')[0],
    Completed: i.lessonsCompleted,
    Upcoming: i.upcomingWorkload,
  }))

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Instructor Performance</CardTitle>
        <CardDescription>
          Completed lessons and upcoming workload by instructor
        </CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData}>
            <CartesianGrid
              stroke="#DCDCD5"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis dataKey="name" fontSize={12} stroke="#5A606A" />
            <YAxis fontSize={12} stroke="#5A606A" allowDecimals={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend />
            <Bar dataKey="Completed" fill="#1E8E5A" radius={[6, 6, 0, 0]} />
            <Bar dataKey="Upcoming" fill="#F2B705" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

export function VehicleUtilizationChart({
  items,
}: {
  items: VehicleUtilizationItem[]
}) {
  const chartData = items.slice(0, 8).map((v) => ({
    reg: v.registrationNumber.slice(-4),
    Utilization: v.utilizationPercent,
  }))

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Vehicle Utilization (%)</CardTitle>
        <CardDescription>
          Active utilization rate across top fleet vehicles
        </CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData}>
            <CartesianGrid
              stroke="#DCDCD5"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis dataKey="reg" fontSize={12} stroke="#5A606A" />
            <YAxis fontSize={12} stroke="#5A606A" domain={[0, 100]} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Bar
              dataKey="Utilization"
              fill="#2A2D32"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

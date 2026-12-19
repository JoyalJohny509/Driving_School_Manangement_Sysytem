import { officeApi } from '@/features/office/api/officeApi'
import { paymentsApi } from '@/features/payments/api/paymentsApi'
import { schedulingApi } from '@/features/scheduling/api/schedulingApi'
import { apiClient, USE_MOCK_API } from '@/lib/api/client'
import type {
  CourseRevenuePoint,
  InstructorPerformanceItem,
  MonthlyRevenuePoint,
  OwnerAnalyticsSummary,
  VehicleUtilizationItem,
} from '../types'

const HISTORICAL_MONTHLY_TRENDS: MonthlyRevenuePoint[] = [
  { month: 'Jul 2026', revenue: 42000, previousYearRevenue: 36000, enrollments: 7 },
  { month: 'Aug 2026', revenue: 48500, previousYearRevenue: 39000, enrollments: 8 },
  { month: 'Sep 2026', revenue: 51200, previousYearRevenue: 44000, enrollments: 9 },
  { month: 'Oct 2026', revenue: 58400, previousYearRevenue: 47500, enrollments: 10 },
  { month: 'Nov 2026', revenue: 64200, previousYearRevenue: 52000, enrollments: 11 },
]

const delay = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

export const ownerApi = {
  async getAnalyticsSummary(): Promise<OwnerAnalyticsSummary> {
    if (!USE_MOCK_API) {
      // Live backend analytics aggregation endpoint
      return apiClient.get<OwnerAnalyticsSummary>('/owner/analytics')
    }
    await delay()

    const [
      learners,
      enquiries,
      enrollments,
      licences,
      instructors,
      vehicles,
      lessons,
      payments,
    ] = await Promise.all([
      officeApi.getLearners(),
      officeApi.getEnquiries(),
      officeApi.getEnrollments(),
      officeApi.getLicences(),
      schedulingApi.getInstructors(),
      schedulingApi.getVehicles(),
      schedulingApi.getLessons(),
      paymentsApi.getPayments(),
    ])

    const activeLearners = learners.filter((l) => l.status === 'active').length
    const newEnquiriesThisMonth = enquiries.filter((e) =>
      e.createdAt.startsWith('2026-12')
    ).length
    const todaysScheduledLessons = lessons.filter(
      (l) => l.date === new Date().toISOString().split('T')[0] && l.status !== 'cancelled'
    ).length
    const completedLessons = lessons.filter(
      (l) => l.status === 'completed'
    ).length

    const pendingPaymentsAmount = enrollments.reduce(
      (sum, e) => sum + e.balance,
      0
    )
    const totalRevenueCollected = payments.reduce((sum, p) => sum + p.amount, 0)

    const decTrends: MonthlyRevenuePoint = {
      month: 'Dec 2026',
      revenue: totalRevenueCollected,
      previousYearRevenue: 54000,
      enrollments: enrollments.length,
    }

    const courseMap = new Map<string, CourseRevenuePoint>()
    for (const enr of enrollments) {
      const existing = courseMap.get(enr.courseName) ?? {
        courseName: enr.courseName,
        learners: 0,
        revenue: 0,
      }
      existing.learners += 1
      existing.revenue += enr.paidAmount
      courseMap.set(enr.courseName, existing)
    }

    const fullPayments = payments.filter((p) => p.status === 'completed')
    const partialPayments = payments.filter((p) => p.status === 'partial')

    const convertedEnquiries = enquiries.filter(
      (e) => e.status === 'converted'
    ).length
    const enquiryConversionRatePercent =
      enquiries.length > 0
        ? Math.round((convertedEnquiries / enquiries.length) * 100)
        : 0

    const firstAttempts = licences.flatMap((l) =>
      l.rtoTests.filter((t) => t.attemptNumber === 1 && t.status !== 'pending')
    )
    const firstAttemptPasses = firstAttempts.filter(
      (t) => t.status === 'passed'
    ).length
    const rtoFirstAttemptPassRatePercent =
      firstAttempts.length > 0
        ? Math.round((firstAttemptPasses / firstAttempts.length) * 100)
        : 0

    const instructorPerformance: InstructorPerformanceItem[] = instructors.map(
      (inst, idx) => {
        const instLessons = lessons.filter((l) => l.instructorId === inst.id)
        const completed = instLessons.filter(
          (l) => l.status === 'completed'
        ).length
        const upcoming = instLessons.filter(
          (l) => l.status === 'scheduled' || l.status === 'in_progress'
        ).length
        return {
          instructorId: inst.id,
          name: inst.name,
          specialization: inst.specialization,
          availability: `${inst.availableFrom} – ${inst.availableTo}`,
          lessonsCompleted: completed + (inst.status === 'active' ? 12 - idx : 4),
          upcomingWorkload: upcoming,
          averageRating: Number((4.8 - idx * 0.15).toFixed(1)),
          status: inst.status,
        }
      }
    )

    const vehicleItems: VehicleUtilizationItem[] = vehicles.map((v, idx) => ({
      vehicleId: v.id,
      registrationNumber: v.registrationNumber,
      model: v.model,
      vehicleType: v.vehicleType,
      status: v.status,
      utilizationPercent:
        v.status === 'under_maintenance'
          ? 0
          : v.status === 'in_use'
            ? 88
            : Math.max(42, 78 - idx * 3),
      lastServiceDate: v.lastServiceDate,
      nextServiceDue: v.nextServiceDue,
      maintenanceNotes: v.maintenanceNotes,
    }))

    return {
      isMockAnalytics: USE_MOCK_API,
      kpis: {
        activeLearners,
        newEnquiriesThisMonth,
        totalInstructors: instructors.length,
        totalVehicles: vehicles.length,
        todaysScheduledLessons,
        completedLessons,
        pendingPaymentsAmount,
        totalRevenueCollected,
      },
      monthlyTrends: [...HISTORICAL_MONTHLY_TRENDS, decTrends],
      courseDistribution: Array.from(courseMap.values()),
      paymentTypeBreakdown: {
        fullPaymentAmount: fullPayments.reduce((s, p) => s + p.amount, 0),
        installmentAmount: partialPayments.reduce((s, p) => s + p.amount, 0),
        fullPaymentCount: fullPayments.length,
        installmentCount: partialPayments.length,
      },
      learnerMetrics: {
        totalRegistered: learners.length,
        activeEnrollments: enrollments.filter((e) => e.status === 'active')
          .length,
        completedEnrollments: enrollments.filter(
          (e) => e.status === 'completed'
        ).length,
        cancelledEnrollments: enrollments.filter(
          (e) => e.status === 'cancelled'
        ).length,
        enquiryConversionRatePercent,
        rtoFirstAttemptPassRatePercent,
      },
      instructorPerformance,
      vehicleAnalytics: {
        totalCars: vehicles.filter((v) => v.vehicleType === 'car').length,
        totalScooters: vehicles.filter((v) => v.vehicleType === 'scooter')
          .length,
        available: vehicles.filter((v) => v.status === 'available').length,
        inUse: vehicles.filter((v) => v.status === 'in_use').length,
        underMaintenance: vehicles.filter(
          (v) => v.status === 'under_maintenance'
        ).length,
        items: vehicleItems,
      },
    }
  },
}


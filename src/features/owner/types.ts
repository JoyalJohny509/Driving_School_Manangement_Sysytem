export interface MonthlyRevenuePoint {
  month: string
  revenue: number
  previousYearRevenue: number
  enrollments: number
}

export interface CourseRevenuePoint {
  courseName: string
  learners: number
  revenue: number
}

export interface InstructorPerformanceItem {
  instructorId: string
  name: string
  specialization: string
  availability: string
  lessonsCompleted: number
  upcomingWorkload: number
  averageRating: number
  status: 'active' | 'inactive'
}

export interface VehicleUtilizationItem {
  vehicleId: string
  registrationNumber: string
  model: string
  vehicleType: 'car' | 'scooter'
  status: 'available' | 'in_use' | 'under_maintenance'
  utilizationPercent: number
  lastServiceDate: string
  nextServiceDue: string
  maintenanceNotes?: string
}

export interface OwnerAnalyticsSummary {
  isMockAnalytics: boolean
  kpis: {
    activeLearners: number
    newEnquiriesThisMonth: number
    totalInstructors: number
    totalVehicles: number
    todaysScheduledLessons: number
    completedLessons: number
    pendingPaymentsAmount: number
    totalRevenueCollected: number
  }
  monthlyTrends: MonthlyRevenuePoint[]
  courseDistribution: CourseRevenuePoint[]
  paymentTypeBreakdown: {
    fullPaymentAmount: number
    installmentAmount: number
    fullPaymentCount: number
    installmentCount: number
  }
  learnerMetrics: {
    totalRegistered: number
    activeEnrollments: number
    completedEnrollments: number
    cancelledEnrollments: number
    enquiryConversionRatePercent: number
    rtoFirstAttemptPassRatePercent: number
  }
  instructorPerformance: InstructorPerformanceItem[]
  vehicleAnalytics: {
    totalCars: number
    totalScooters: number
    available: number
    inUse: number
    underMaintenance: number
    items: VehicleUtilizationItem[]
  }
}


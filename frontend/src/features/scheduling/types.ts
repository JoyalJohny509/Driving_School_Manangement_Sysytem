export type InstructorSpecialization = 'car' | 'scooter' | 'both'

export type InstructorStatus = 'active' | 'inactive'

export type InstructorShift = 'morning' | 'evening' | 'full_day'

export interface Instructor {
  id: string
  name: string
  gender: 'female' | 'male'
  phone: string
  email: string
  specialization: InstructorSpecialization
  assignedVehicleId: string | null
  shift: InstructorShift
  availableFrom: string // HH:MM (24h)
  availableTo: string // HH:MM (24h)
  workingDays: number[] // 0=Sun .. 6=Sat
  hourlyRate: number
  isAbsent?: boolean
  status: InstructorStatus
}

export type FleetVehicleType = 'car' | 'scooter'

export type TransmissionType = 'manual' | 'automatic' | 'gearless'

export type VehicleStatus = 'available' | 'in_use' | 'under_maintenance'

export interface FleetVehicle {
  id: string
  registrationNumber: string
  model: string
  vehicleType: FleetVehicleType
  transmission: TransmissionType
  status: VehicleStatus
  assignedInstructorId: string | null
  lastServiceDate: string
  nextServiceDue: string
  insuranceExpiry: string
  permitExpiry: string
  pucExpiry?: string
  fitnessExpiry?: string
  recentInstructorName?: string | null
  fuelExpenses: number
  repairExpenses: number
  breakdownCount: number
  maintenanceNotes?: string
}

export type LessonType = 'car' | 'scooter' | 'refresher' | 'extra'

export type ScheduledLessonStatus =
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled'

export interface ScheduledLesson {
  id: string
  learnerId: string
  learnerName: string
  learnerPhone: string
  instructorId: string
  instructorName: string
  vehicleId: string
  vehicleRegistration: string
  vehicleModel?: string
  courseId: string
  courseName: string
  lessonType: LessonType
  date: string // YYYY-MM-DD
  startTime: string // HH:MM (24h)
  durationMinutes: number
  pickupLocation: string
  homePickup?: boolean
  status: ScheduledLessonStatus
  rawStatus?: 'scheduled' | 'reassigned' | 'completed' | 'cancelled' | 'late_cancelled'
  lateCancelled?: boolean
  extraLessonPrice?: number
  notes?: string
}

export interface TrafficFine {
  id: string
  vehicleId: string
  vehicleRegistration: string
  instructorId: string | null
  instructorName: string
  fineDate: string
  amount: number
  reason: string
  status: 'unpaid' | 'paid'
}

export interface ScheduleChangeNotification {
  id: string
  learnerId: string
  learnerName: string
  message: string
  createdAt: string
}

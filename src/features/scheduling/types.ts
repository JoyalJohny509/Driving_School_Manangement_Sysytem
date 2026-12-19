export type InstructorSpecialization = 'car' | 'scooter' | 'both'

export type InstructorStatus = 'active' | 'inactive'

export interface Instructor {
  id: string
  name: string
  phone: string
  email: string
  specialization: InstructorSpecialization
  assignedVehicleId: string | null
  availableFrom: string // HH:MM (24h)
  availableTo: string // HH:MM (24h)
  workingDays: number[] // 0=Sun .. 6=Sat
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
  maintenanceNotes?: string
}

export type LessonType = 'car' | 'scooter' | 'refresher'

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
  courseId: string
  courseName: string
  lessonType: LessonType
  date: string // YYYY-MM-DD
  startTime: string // HH:MM (24h)
  durationMinutes: number
  pickupLocation: string
  status: ScheduledLessonStatus
  notes?: string
}


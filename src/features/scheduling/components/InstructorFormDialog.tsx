import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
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
import { Select } from '@/components/ui/select'
import { useSaveInstructor, useVehicles } from '../hooks/useSchedulingQueries'
import { instructorFormSchema, type InstructorFormValues } from '../schemas'
import type { Instructor } from '../types'

interface InstructorFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingInstructor?: Instructor | null
}

export function InstructorFormDialog({
  open,
  onOpenChange,
  editingInstructor,
}: InstructorFormDialogProps) {
  const { data: vehicles = [] } = useVehicles()
  const saveInstructor = useSaveInstructor()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InstructorFormValues>({
    resolver: zodResolver(instructorFormSchema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      specialization: 'car',
      assignedVehicleId: '',
      availableFrom: '07:00',
      availableTo: '17:00',
      status: 'active',
    },
  })

  useEffect(() => {
    if (!open) return
    if (editingInstructor) {
      reset({
        name: editingInstructor.name,
        phone: editingInstructor.phone,
        email: editingInstructor.email,
        specialization: editingInstructor.specialization,
        assignedVehicleId: editingInstructor.assignedVehicleId ?? '',
        availableFrom: editingInstructor.availableFrom,
        availableTo: editingInstructor.availableTo,
        status: editingInstructor.status,
      })
    } else {
      reset({
        name: '',
        phone: '',
        email: '',
        specialization: 'car',
        assignedVehicleId: '',
        availableFrom: '07:00',
        availableTo: '17:00',
        status: 'active',
      })
    }
  }, [open, editingInstructor, reset])

  const onSubmit = async (values: InstructorFormValues) => {
    await saveInstructor.mutateAsync({
      values,
      editingId: editingInstructor?.id,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingInstructor ? 'Edit Instructor' : 'Add Instructor'}
          </DialogTitle>
          <DialogDescription>
            Configure instructor contact details, specialization, vehicle, and
            daily availability window.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="inst-name">Full Name *</Label>
            <Input
              id="inst-name"
              placeholder="e.g. Vikram Singh"
              aria-invalid={Boolean(errors.name)}
              {...register('name')}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="inst-phone">Phone *</Label>
              <Input
                id="inst-phone"
                placeholder="+91 98450 31001"
                aria-invalid={Boolean(errors.phone)}
                {...register('phone')}
              />
              {errors.phone && (
                <p className="text-xs text-destructive">
                  {errors.phone.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inst-email">Email *</Label>
              <Input
                id="inst-email"
                type="email"
                placeholder="vikram@driveflow.local"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="inst-spec">Specialization *</Label>
              <Select id="inst-spec" {...register('specialization')}>
                <option value="car">Car</option>
                <option value="scooter">Two-Wheeler / Scooter</option>
                <option value="both">Both (Car &amp; Scooter)</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inst-veh">Assigned Vehicle</Label>
              <Select id="inst-veh" {...register('assignedVehicleId')}>
                <option value="">Unassigned</option>
                {vehicles.map((veh) => (
                  <option key={veh.id} value={veh.id}>
                    {veh.registrationNumber} — {veh.model}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="inst-from">Available From *</Label>
              <Input
                id="inst-from"
                type="time"
                aria-invalid={Boolean(errors.availableFrom)}
                {...register('availableFrom')}
              />
              {errors.availableFrom && (
                <p className="text-xs text-destructive">
                  {errors.availableFrom.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inst-to">Available To *</Label>
              <Input
                id="inst-to"
                type="time"
                aria-invalid={Boolean(errors.availableTo)}
                {...register('availableTo')}
              />
              {errors.availableTo && (
                <p className="text-xs text-destructive">
                  {errors.availableTo.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inst-status">Status</Label>
              <Select id="inst-status" {...register('status')}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || saveInstructor.isPending}
            >
              {saveInstructor.isPending
                ? 'Saving...'
                : editingInstructor
                  ? 'Update Instructor'
                  : 'Add Instructor'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


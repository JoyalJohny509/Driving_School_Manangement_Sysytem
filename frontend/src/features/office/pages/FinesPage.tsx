import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, CheckCircle2, Plus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  useCreateTrafficFine,
  useToggleFineStatus,
  useTrafficFines,
  useVehicles,
} from '@/features/scheduling/hooks/useSchedulingQueries'

const fineFormSchema = z.object({
  vehicleId: z.string().min(1, 'Select a vehicle'),
  fineDate: z.string().min(4, 'Select fine date'),
  amount: z.number().positive('Fine amount must be greater than ₹0'),
  reason: z.string().trim().min(4, 'Enter the violation reason'),
})

type FineFormValues = z.infer<typeof fineFormSchema>

export function FinesPage() {
  const { data: fines, isLoading, isError, refetch } = useTrafficFines()
  const { data: vehicles = [] } = useVehicles()
  const createFine = useCreateTrafficFine()
  const toggleStatus = useToggleFineStatus()

  const [addOpen, setAddOpen] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FineFormValues>({
    resolver: zodResolver(fineFormSchema),
    defaultValues: {
      vehicleId: vehicles[0]?.id ?? 'VEH-CAR-01',
      fineDate: '2026-12-19',
      amount: 500,
      reason: '',
    },
  })

  const onSubmit = async (values: FineFormValues) => {
    await createFine.mutateAsync(values)
    reset()
    setAddOpen(false)
  }

  if (isLoading) return <LoadingState rows={4} />
  if (isError || !fines) {
    return (
      <ErrorState
        title="Unable to load Traffic Fines"
        message="Could not fetch fine records. Please retry."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Traffic Fine Management
          </h2>
          <p className="text-sm text-muted-foreground">
            Record vehicle fines, auto-identify responsible instructors from
            assigned lesson/vehicle history, and track settlement.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="size-4" />
          Record Fine
        </Button>
      </div>

      {fines.length === 0 ? (
        <EmptyState
          title="No traffic fines recorded"
          description="All fleet vehicles have a clean record."
        />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fine ID &amp; Date</TableHead>
                <TableHead>Vehicle</TableHead>
                <TableHead>Responsible Instructor</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fines.map((fine) => (
                <TableRow key={fine.id}>
                  <TableCell>
                    <p className="font-mono text-xs font-semibold">{fine.id}</p>
                    <p className="text-xs text-muted-foreground">
                      {fine.fineDate}
                    </p>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {fine.vehicleRegistration}
                  </TableCell>
                  <TableCell>{fine.instructorName}</TableCell>
                  <TableCell className="max-w-xs text-xs">
                    {fine.reason}
                  </TableCell>
                  <TableCell className="font-semibold">
                    ₹{fine.amount.toLocaleString('en-IN')}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        fine.status === 'paid' ? 'success' : 'destructive'
                      }
                      className="capitalize"
                    >
                      {fine.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleStatus.mutate(fine.id)}
                    >
                      {fine.status === 'paid' ? (
                        <>
                          <AlertTriangle className="size-3.5" />
                          Mark Unpaid
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="size-3.5" />
                          Mark Paid
                        </>
                      )}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Traffic Fine</DialogTitle>
            <DialogDescription>
              The responsible instructor is automatically matched from lesson or
              vehicle assignment history.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="fine-veh">Vehicle *</Label>
              <Select id="fine-veh" {...register('vehicleId')}>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} — {v.model}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fine-date">Fine Date *</Label>
                <Input id="fine-date" type="date" {...register('fineDate')} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fine-amt">Amount (₹) *</Label>
                <Input
                  id="fine-amt"
                  type="number"
                  aria-invalid={Boolean(errors.amount)}
                  {...register('amount', { valueAsNumber: true })}
                />
                {errors.amount && (
                  <p className="text-xs text-destructive">
                    {errors.amount.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fine-reason">Violation Reason *</Label>
              <Textarea
                id="fine-reason"
                placeholder="e.g. Signal jump / Stop line violation"
                aria-invalid={Boolean(errors.reason)}
                {...register('reason')}
              />
              {errors.reason && (
                <p className="text-xs text-destructive">
                  {errors.reason.message}
                </p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || createFine.isPending}
              >
                {createFine.isPending ? 'Saving...' : 'Save Fine'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}


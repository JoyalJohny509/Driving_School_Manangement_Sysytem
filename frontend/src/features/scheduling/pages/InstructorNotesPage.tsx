import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, CloudOff, Send } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { apiClient } from '@/lib/api/client'
import { queueOfflineNote } from '@/lib/offline/db'
import { useOfflineSync } from '@/lib/offline/use-offline-sync'
import { useScheduledLessons } from '../hooks/useSchedulingQueries'

const noteSchema = z.object({
  lessonId: z.string().min(1, 'Select a lesson'),
  notes: z.string().trim().min(5, 'Enter at least 5 characters of feedback'),
  vehicleControl: z.number().min(1).max(5),
  roadAwareness: z.number().min(1).max(5),
  parking: z.number().min(1).max(5),
})

type NoteFormValues = z.infer<typeof noteSchema>

export function InstructorNotesPage() {
  const { data: lessons = [] } = useScheduledLessons()
  const { isOnline, pendingCount, refreshPendingCount } = useOfflineSync()
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const todaysLessons = lessons.filter((l) => l.date === '2026-12-19')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NoteFormValues>({
    resolver: zodResolver(noteSchema),
    defaultValues: {
      lessonId: todaysLessons[0]?.id ?? 'SCH-501',
      notes: '',
      vehicleControl: 4,
      roadAwareness: 4,
      parking: 3,
    },
  })

  const onSubmit = async (values: NoteFormValues) => {
    const lesson = lessons.find((l) => l.id === values.lessonId)
    const clientMutationId = `note-${values.lessonId}-${Date.now()}`
    const skillRatings = {
      vehicleControl: values.vehicleControl,
      roadAwareness: values.roadAwareness,
      parking: values.parking,
    }

    if (!navigator.onLine) {
      await queueOfflineNote({
        clientMutationId,
        lessonId: values.lessonId,
        learnerId: lesson?.learnerId ?? 'LRN-2001',
        notes: values.notes,
        skillRatings,
      })
      await refreshPendingCount()
      setStatusMessage(
        'Saved offline in IndexedDB. Will sync automatically when online.'
      )
      reset({ ...values, notes: '' })
      return
    }

    await apiClient.post(
      `/instructor/lessons/${values.lessonId}/notes`,
      {
        learner_id: lesson?.learnerId ?? 'LRN-2001',
        notes: values.notes,
        skill_ratings: skillRatings,
        client_mutation_id: clientMutationId,
      },
      { idempotencyKey: clientMutationId }
    )
    setStatusMessage('Lesson notes & skill ratings submitted.')
    reset({ ...values, notes: '' })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Post-Lesson Notes &amp; Skill Ratings
          </h2>
          <p className="text-sm text-muted-foreground">
            Record lesson feedback and ratings. Queues automatically in
            IndexedDB when offline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isOnline && (
            <Badge variant="warning" className="gap-1">
              <CloudOff className="size-3.5" />
              Offline – Will sync
            </Badge>
          )}
          {pendingCount > 0 && (
            <Badge variant="secondary">{pendingCount} queued</Badge>
          )}
        </div>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="text-base">Submit Lesson Evaluation</CardTitle>
          <CardDescription>
            Idempotency keys prevent duplicate submissions during sync.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="note-lesson">Lesson *</Label>
              <Select id="note-lesson" {...register('lessonId')}>
                {todaysLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.startTime} — {l.learnerName} ({l.vehicleRegistration})
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="rate-vc">Vehicle Control (1-5)</Label>
                <Input
                  id="rate-vc"
                  type="number"
                  min={1}
                  max={5}
                  {...register('vehicleControl', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rate-ra">Road Awareness (1-5)</Label>
                <Input
                  id="rate-ra"
                  type="number"
                  min={1}
                  max={5}
                  {...register('roadAwareness', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rate-pk">Parking (1-5)</Label>
                <Input
                  id="rate-pk"
                  type="number"
                  min={1}
                  max={5}
                  {...register('parking', { valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="note-text">Feedback Notes *</Label>
              <Textarea
                id="note-text"
                placeholder="Clutch control, mirror checks, areas to practice next..."
                aria-invalid={Boolean(errors.notes)}
                {...register('notes')}
              />
              {errors.notes && (
                <p className="text-xs text-destructive">
                  {errors.notes.message}
                </p>
              )}
            </div>

            {statusMessage && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="size-4" />
                {statusMessage}
              </div>
            )}

            <Button type="submit" disabled={isSubmitting}>
              <Send className="size-4" />
              {isOnline ? 'Submit Notes' : 'Save Offline (Will Sync)'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}


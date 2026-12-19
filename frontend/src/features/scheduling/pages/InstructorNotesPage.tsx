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

const PRACTISED_SKILLS = [
  'Steering',
  'Clutch and brake control',
  'Reverse parking',
  'Hill start',
  'Traffic awareness',
  'Road safety',
] as const

const noteSchema = z.object({
  lessonId: z.string().min(1, 'Select a lesson'),
  notes: z.string().trim().min(5, 'Enter at least 5 characters of feedback'),
  steering: z.number().min(1).max(5),
  clutchBrakeControl: z.number().min(1).max(5),
  reverseParking: z.number().min(1).max(5),
  hillStart: z.number().min(1).max(5),
  trafficAwareness: z.number().min(1).max(5),
  roadSafety: z.number().min(1).max(5),
})

type NoteFormValues = z.infer<typeof noteSchema>

export function InstructorNotesPage() {
  const { data: lessons = [] } = useScheduledLessons()
  const { isOnline, pendingCount, refreshPendingCount } = useOfflineSync()
  const [skillsPractised, setSkillsPractised] = useState<string[]>([
    'Steering',
    'Clutch and brake control',
  ])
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
      steering: 4,
      clutchBrakeControl: 4,
      reverseParking: 3,
      hillStart: 4,
      trafficAwareness: 4,
      roadSafety: 5,
    },
  })

  const toggleSkill = (skill: string) => {
    setSkillsPractised((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    )
  }

  const onSubmit = async (values: NoteFormValues) => {
    const lesson = lessons.find((l) => l.id === values.lessonId)
    const clientMutationId = `note-${values.lessonId}-${Date.now()}`
    const skillRatings = {
      steering: values.steering,
      clutchBrakeControl: values.clutchBrakeControl,
      reverseParking: values.reverseParking,
      hillStart: values.hillStart,
      trafficAwareness: values.trafficAwareness,
      roadSafety: values.roadSafety,
    }
    const formattedNotes = `[Skills: ${skillsPractised.join(', ') || 'General'}] ${values.notes}`

    if (!navigator.onLine) {
      await queueOfflineNote({
        clientMutationId,
        lessonId: values.lessonId,
        learnerId: lesson?.learnerId ?? 'LRN-2001',
        notes: formattedNotes,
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
        notes: formattedNotes,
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
            Record skills practised, performance ratings, and feedback. Queues
            automatically in IndexedDB when offline.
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

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="text-base">Submit Lesson Evaluation</CardTitle>
          <CardDescription>
            Shared with other instructors, the learner, and linked parents.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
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

            <div className="space-y-2">
              <Label>Skills Practised in This Lesson</Label>
              <div className="flex flex-wrap gap-2">
                {PRACTISED_SKILLS.map((skill) => {
                  const active = skillsPractised.includes(skill)
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-background text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {skill}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="r-steer" className="text-xs">
                  Steering (1-5)
                </Label>
                <Input
                  id="r-steer"
                  type="number"
                  min={1}
                  max={5}
                  {...register('steering', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="r-clutch" className="text-xs">
                  Clutch &amp; Brake (1-5)
                </Label>
                <Input
                  id="r-clutch"
                  type="number"
                  min={1}
                  max={5}
                  {...register('clutchBrakeControl', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="r-park" className="text-xs">
                  Reverse Parking (1-5)
                </Label>
                <Input
                  id="r-park"
                  type="number"
                  min={1}
                  max={5}
                  {...register('reverseParking', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="r-hill" className="text-xs">
                  Hill Start (1-5)
                </Label>
                <Input
                  id="r-hill"
                  type="number"
                  min={1}
                  max={5}
                  {...register('hillStart', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="r-traffic" className="text-xs">
                  Traffic Awareness (1-5)
                </Label>
                <Input
                  id="r-traffic"
                  type="number"
                  min={1}
                  max={5}
                  {...register('trafficAwareness', { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="r-safety" className="text-xs">
                  Road Safety (1-5)
                </Label>
                <Input
                  id="r-safety"
                  type="number"
                  min={1}
                  max={5}
                  {...register('roadSafety', { valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="note-text">Instructor Feedback Notes *</Label>
              <Textarea
                id="note-text"
                placeholder="Performance summary, handover notes for next instructor, areas to practice..."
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

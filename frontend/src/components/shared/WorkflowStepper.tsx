import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export const WORKFLOW_STAGES = [
  { step: 1, label: 'Enquiry' },
  { step: 2, label: 'Profile & KYC' },
  { step: 3, label: 'Course' },
  { step: 4, label: 'Schedule' },
  { step: 5, label: 'Payment' },
  { step: 6, label: 'RTO Licence' },
] as const

interface WorkflowStepperProps {
  /** 1-indexed active stage (1 = Enquiry, ..., 6 = RTO Licence) */
  currentStep: 1 | 2 | 3 | 4 | 5 | 6
  className?: string
}

export function WorkflowStepper({
  currentStep,
  className,
}: WorkflowStepperProps) {
  return (
    <ol
      aria-label="Learner journey progress"
      className={cn(
        'flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-card px-3 py-2.5',
        className
      )}
    >
      {WORKFLOW_STAGES.map(({ step, label }, idx) => {
        const done = step < currentStep
        const active = step === currentStep
        return (
          <li key={step} className="flex shrink-0 items-center gap-1.5">
            <span
              className={cn(
                'inline-flex size-5 items-center justify-center rounded-full border text-[10px] font-semibold tabular-nums',
                done
                  ? 'border-status-ready-border bg-status-ready-muted text-status-ready-foreground'
                  : active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-muted text-muted-foreground'
              )}
            >
              {done ? <Check className="size-3" /> : step}
            </span>
            <span
              className={cn(
                'text-xs whitespace-nowrap',
                active
                  ? 'font-medium text-foreground'
                  : done
                    ? 'text-status-ready-foreground'
                    : 'text-muted-foreground'
              )}
            >
              {label}
            </span>
            {idx < WORKFLOW_STAGES.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'mx-1 h-px w-4 sm:w-6',
                  done ? 'bg-status-ready' : 'bg-border'
                )}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}


import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-[11px] font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none transition-[color,box-shadow]',
  {
    variants: {
      variant: {
        default:
          'border-status-info-border bg-status-info-muted text-status-info-foreground',
        secondary:
          'border-border bg-secondary text-secondary-foreground',
        destructive:
          'border-status-conflict-border bg-status-conflict-muted text-status-conflict-foreground',
        outline: 'border-border bg-card text-foreground',
        success:
          'border-status-ready-border bg-status-ready-muted text-status-ready-foreground',
        warning:
          'border-status-warning-border bg-status-warning-muted text-status-warning-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }

import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

function Select({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className={cn('relative inline-flex w-full items-center', className)}>
      <select
        data-slot="select"
        className={cn(
          'border-input bg-card text-foreground hover:bg-muted/40 flex h-9 w-full appearance-none rounded-md border py-1 pr-8 pl-3 text-sm font-normal shadow-xs transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-50',
          'focus-visible:border-ring focus-visible:ring-ring/20 focus-visible:ring-2',
          'aria-invalid:border-destructive aria-invalid:ring-destructive/20'
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground"
      />
    </div>
  )
}

export { Select }

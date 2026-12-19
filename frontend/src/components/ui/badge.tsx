import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none transition-[color,box-shadow]',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[#168C9A] text-white',
        secondary: 'border-[#E2E8F0] bg-[#EEF2F6] text-[#11151C]',
        destructive:
          'border-transparent bg-[#D32F2F] text-white',
        outline: 'border-[#E2E8F0] bg-white text-[#11151C]',
        success:
          'border-[#1E8E5A]/30 bg-[#1E8E5A]/12 text-[#1E8E5A]',
        warning:
          'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#92400E]',
        licence:
          'border-[#168C9A]/30 bg-[#168C9A]/12 text-[#168C9A]',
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


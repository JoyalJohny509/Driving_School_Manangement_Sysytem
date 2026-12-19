import { cn } from '@/lib/utils'

interface FirstGearLogoProps {
  compact?: boolean
  tone?: 'dark' | 'light'
  className?: string
}

export function FirstGearLogo({
  compact = false,
  tone = 'dark',
  className,
}: FirstGearLogoProps) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#2A2D32] ring-1 ring-border',
          compact ? 'size-11' : 'size-14'
        )}
      >
        <img
          src="/firstgear-logo.jpg"
          alt="FirstGear Driving School"
          width={56}
          height={56}
          className="h-full w-full scale-110 object-contain opacity-100"
        />
      </div>

      {!compact && (
        <div className="min-w-0 leading-tight">
          <p
            className={cn(
              'truncate font-display text-sm font-bold tracking-tight',
              tone === 'light' ? 'text-white' : 'text-foreground'
            )}
          >
            FIRST<span className="text-[#F2B705]">GEAR</span>
          </p>
          <p
            className={cn(
              'truncate text-[10px] font-medium tracking-wider uppercase',
              tone === 'light' ? 'text-sidebar-foreground/75' : 'text-muted-foreground'
            )}
          >
            Driving School
          </p>
        </div>
      )}
    </div>
  )
}

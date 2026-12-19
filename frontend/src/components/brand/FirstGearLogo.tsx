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
          'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-black ring-1 ring-white/15',
          compact ? 'size-9' : 'size-11'
        )}
      >
        <img
          src="/firstgear-logo.jpg"
          alt="FirstGear Driving School"
          width={44}
          height={44}
          className="h-full w-full scale-110 object-contain"
        />
      </div>

      {!compact && (
        <div className="min-w-0 leading-tight">
          <p
            className={cn(
              'truncate font-display text-sm font-bold tracking-tight',
              tone === 'light' ? 'text-white' : 'text-[#11151C]'
            )}
          >
            FIRST<span className="text-[#F59E0B]">GEAR</span>
          </p>
          <p
            className={cn(
              'truncate text-[10px] font-medium tracking-wider uppercase',
              tone === 'light' ? 'text-[#F8FAFC]/75' : 'text-[#475569]'
            )}
          >
            Driving School
          </p>
        </div>
      )}
    </div>
  )
}

import type { LucideIcon } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  subtitle: string
  icon: LucideIcon
  tone?: 'primary' | 'success' | 'warning' | 'neutral' | 'licence'
}

const TONE_STYLES: Record<NonNullable<StatCardProps['tone']>, string> = {
  primary: 'bg-[#168C9A]/15 text-[#11151C] border border-[#168C9A]/45',
  success: 'bg-[#1E8E5A]/12 text-[#1E8E5A] border border-[#1E8E5A]/30',
  warning: 'bg-[#D32F2F]/12 text-[#D32F2F] border border-[#D32F2F]/30',
  neutral: 'bg-[#EEF2F6] text-[#11151C] border border-[#E2E8F0]',
  licence: 'bg-[#168C9A]/12 text-[#168C9A] border border-[#168C9A]/30',
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'primary',
}: StatCardProps) {
  return (
    <Card className="bg-white py-5 transition-colors hover:border-[#168C9A]">
      <CardContent className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <p className="font-display text-2xl font-bold tracking-tight text-[#11151C] sm:text-3xl">
            {value}
          </p>
          <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl',
            TONE_STYLES[tone]
          )}
        >
          <Icon className="size-5" />
        </div>
      </CardContent>
    </Card>
  )
}

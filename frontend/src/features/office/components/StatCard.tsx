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
  primary: 'bg-primary/12 text-primary border border-primary/30',
  success: 'bg-success/12 text-success border border-success/30',
  warning: 'bg-destructive/12 text-destructive border border-destructive/30',
  neutral: 'bg-secondary text-foreground border border-border',
  licence: 'bg-licence/12 text-licence border border-licence/30',
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'primary',
}: StatCardProps) {
  return (
    <Card className="bg-card py-5 transition-colors hover:border-primary/60">
      <CardContent className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <p className="font-display text-2xl font-bold tracking-tight tabular-nums text-foreground sm:text-3xl">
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

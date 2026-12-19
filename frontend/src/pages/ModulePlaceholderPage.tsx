import { Layers } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/shared/StateViews'
import type { NavItem } from '@/config/navigation'

interface ModulePlaceholderPageProps {
  module: NavItem
  roleLabel: string
}

export function ModulePlaceholderPage({
  module,
  roleLabel,
}: ModulePlaceholderPageProps) {
  const Icon = module.icon

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{roleLabel}</Badge>
        <Badge variant="outline" className="gap-1">
          <Layers className="size-3" />
          Route: {module.path}
        </Badge>
        {module.badge && <Badge variant="success">{module.badge}</Badge>}
      </div>

      <EmptyState
        title={`${module.title} Module`}
        description={`${module.description}. The routing, layout shell, TanStack Query client, Zod validation, and offline storage foundation are ready for implementation.`}
        action={
          <div className="inline-flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">
            <Icon className="size-4 text-primary" />
            <span>Ready to build next</span>
          </div>
        }
      />
    </div>
  )
}


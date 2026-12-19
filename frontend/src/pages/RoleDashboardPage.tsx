import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Database, Wifi } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ROLE_NAVIGATION } from '@/config/navigation'
import { useRole } from '@/context/role-context'
import { ROLE_CONFIG } from '@/types/roles'

export function RoleDashboardPage() {
  const { role, user } = useRole()
  const config = ROLE_CONFIG[role]
  const modules = ROLE_NAVIGATION[role].slice(1)

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <Card className="border-primary/15 bg-gradient-to-br from-primary/5 via-card to-card">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="secondary" className="mb-2">
                {config.label} Portal
              </Badge>
              <CardTitle className="text-xl sm:text-2xl">
                Welcome back, {user.name}
              </CardTitle>
              <CardDescription className="mt-1">
                {config.description}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="size-3.5" />
                PWA Ready
              </Badge>
              <Badge variant="outline" className="gap-1">
                <Database className="size-3.5" />
                IndexedDB Active
              </Badge>
              <Badge variant="outline" className="gap-1">
                <Wifi className="size-3.5" />
                SSE + Polling Fallback
              </Badge>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Module Directory */}
      <div>
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
          {config.label} Modules ({modules.length})
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((mod) => {
            const Icon = mod.icon
            return (
              <Link key={mod.path} to={mod.path} className="group block">
                <Card className="h-full transition-all hover:border-primary/40 hover:shadow-md">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-5" />
                      </div>
                      {mod.badge && (
                        <Badge variant="secondary">{mod.badge}</Badge>
                      )}
                    </div>
                    <CardTitle className="mt-3 flex items-center justify-between text-base">
                      <span>{mod.title}</span>
                      <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </CardTitle>
                    <CardDescription>{mod.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <span className="text-xs font-medium text-muted-foreground">
                      Foundation ready · Module queued
                    </span>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}


import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  ChevronDown,
  Download,
  LogOut,
  Menu,
  X,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { OfflineStatusBadge } from '@/components/shared/OfflineStatusBadge'
import { ROLE_NAVIGATION } from '@/config/navigation'
import { useRole } from '@/context/RoleContext'
import { USE_MOCKS } from '@/lib/api/client'
import { useOfflineSync } from '@/lib/offline/use-offline-sync'
import { cn } from '@/lib/utils'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function AppShell() {
  const { role, user, setRole, logout } = useRole()
  const location = useLocation()
  const syncState = useOfflineSync()

  const collapsed = false
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null)
  const mobileOpen = mobileOpenPath === location.pathname
  const setMobileOpen = (open: boolean) =>
    setMobileOpenPath(open ? location.pathname : null)
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)

  const navItems = ROLE_NAVIGATION[role]
  const activeNav =
    navItems.find((item) => item.path === location.pathname) ??
    navItems.find(
      (item) =>
        item.path !== ROLE_CONFIG[role].basePath &&
        location.pathname.startsWith(`${item.path}/`)
    ) ??
    navItems[0]

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const handleInstallPwa = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  const sidebarInner = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-4">
        <NavLink
          to={ROLE_CONFIG[role].basePath}
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground"
        >
          <span className="inline-flex size-6 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            F
          </span>
          <span>FirstGear</span>
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            {ROLE_CONFIG[role].label}
          </span>
        </NavLink>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(false)}
          className="size-7 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="size-4" />
        </Button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
        <p className="px-3 pb-1.5 text-[11px] font-medium text-muted-foreground">
          {ROLE_CONFIG[role].label} Workspace
        </p>
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === ROLE_CONFIG[role].basePath}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-r-md border-l-2 px-3 py-2 text-sm transition-colors',
                  isActive
                    ? 'border-primary bg-muted font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )
              }
            >
              <Icon className="size-4 shrink-0" />
              <span className="flex-1 truncate">{item.title}</span>
              {item.badge && (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                  {item.badge}
                </span>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Bottom Install & Workspace Info */}
      <div className="space-y-2 border-t border-sidebar-border p-3">
        {installPrompt && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleInstallPwa()}
            className="w-full justify-start gap-2"
          >
            <Download className="size-3.5" />
            Install App
          </Button>
        )}
        <div className="flex items-center gap-2.5 px-1 py-0.5">
          <Avatar className="size-7 border border-border">
            <AvatarFallback className="bg-muted text-[11px] font-medium text-foreground">
              {user.avatarInitials}
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-foreground">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {user.subtitle}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Fixed Left Sidebar (Desktop) */}
      <aside className="hidden w-60 shrink-0 border-r border-sidebar-border lg:block">
        <div className="sticky top-0 h-screen">{sidebarInner}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-foreground/25 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-60 border-r border-sidebar-border shadow-md">
            {sidebarInner}
          </aside>
        </div>
      )}

      {/* Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Slim 56px Top Utility Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              className="size-8 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </Button>
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-2 text-sm"
            >
              <span className="hidden text-muted-foreground sm:inline">
                {ROLE_CONFIG[role].label}
              </span>
              <span className="hidden text-muted-foreground/50 sm:inline">
                /
              </span>
              <h1 className="truncate font-semibold tracking-tight text-foreground">
                {activeNav?.title ?? 'Overview'}
              </h1>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <OfflineStatusBadge syncState={syncState} />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-2 rounded-md border border-border bg-card px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted/60"
                  aria-label="Account menu"
                >
                  <Avatar className="size-5">
                    <AvatarFallback className="bg-primary text-[9px] font-semibold text-primary-foreground">
                      {user.avatarInitials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden max-w-[100px] truncate sm:inline">
                    {user.name.split(' ')[0]}
                  </span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="space-y-0.5">
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="text-xs font-normal text-muted-foreground">
                    {user.email}
                  </p>
                </DropdownMenuLabel>

                {USE_MOCKS && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
                      Switch Demo Workspace
                    </DropdownMenuLabel>
                    {(Object.keys(ROLE_CONFIG) as UserRole[]).map((roleKey) => {
                      const meta = ROLE_CONFIG[roleKey]
                      return (
                        <DropdownMenuItem
                          key={roleKey}
                          onClick={() => setRole(roleKey)}
                          className="flex items-center justify-between py-1.5"
                        >
                          <span className="text-sm">{meta.label}</span>
                          {role === roleKey && (
                            <Badge variant="secondary">Active</Badge>
                          )}
                        </DropdownMenuItem>
                      )
                    })}
                  </>
                )}

                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={logout}
                  className="gap-2 text-status-conflict-foreground focus:text-status-conflict-foreground"
                >
                  <LogOut className="size-3.5" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 px-4 py-6 sm:px-6">
          <div className="mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

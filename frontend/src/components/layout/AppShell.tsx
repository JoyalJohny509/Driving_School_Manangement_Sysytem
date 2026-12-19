import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  ChevronDown,
  Download,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
} from 'lucide-react'
import { FirstGearLogo } from '@/components/brand/FirstGearLogo'
import { LogoWatermark } from '@/components/brand/LogoWatermark'
import { OfflineStatusBadge } from '@/components/shared/OfflineStatusBadge'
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
import { Separator } from '@/components/ui/separator'
import { ROLE_NAVIGATION } from '@/config/navigation'
import { useRole } from '@/context/role-context'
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

  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null)
  const mobileOpen = mobileOpenPath === location.pathname
  const setMobileOpen = (open: boolean) =>
    setMobileOpenPath(open ? location.pathname : null)
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)

  const navItems = ROLE_NAVIGATION[role]
  const activeNav =
    location.pathname === '/account'
      ? {
          title: 'Account Settings',
          description: 'Manage your FirstGear profile and preferences',
        }
      : navItems.find((item) => item.path === location.pathname) ??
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

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white text-[#2A2D32]">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between px-4">
        <FirstGearLogo compact={collapsed} tone="dark" />
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setCollapsed((prev) => !prev)}
          className="hidden size-8 text-[#5A606A] hover:bg-[#F4F4F1] hover:text-[#2A2D32] lg:inline-flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4" />
          ) : (
            <PanelLeftClose className="size-4" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(false)}
          className="size-8 text-[#5A606A] hover:bg-[#F4F4F1] hover:text-[#2A2D32] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-4" />
        </Button>
      </div>

      <Separator className="bg-border" />

      {/* Active Role Pill */}
      {!collapsed && (
        <div className="px-4 py-3">
          <div className="rounded-xl border border-border bg-[#F4F4F1] px-3 py-2">
            <p className="text-[10px] font-semibold tracking-wider text-[#168C9A] uppercase">
              Active Workspace
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#2A2D32]">
              {ROLE_CONFIG[role].label} Portal
            </p>
          </div>
        </div>
      )}

      {/* Grouped Navigation Links */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
        {Array.from(new Set(navItems.map((i) => i.group))).map((groupName) => (
          <div key={groupName} className="space-y-1">
            {!collapsed && (
              <p className="px-3 pb-0.5 text-[10px] font-semibold tracking-wider text-[#5A606A] uppercase">
                {groupName}
              </p>
            )}
            {navItems
              .filter((item) => item.group === groupName)
              .map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === ROLE_CONFIG[role].basePath}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-[#168C9A] font-semibold text-white'
                          : 'text-[#2A2D32] hover:bg-[#F4F4F1] hover:text-[#2A2D32]',
                        collapsed && 'justify-center px-2'
                      )
                    }
                    title={collapsed ? item.title : undefined}
                  >
                    <Icon className="size-4 shrink-0" />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate">{item.title}</span>
                        {item.badge && (
                          <Badge variant="secondary" className="text-[10px]">
                            {item.badge}
                          </Badge>
                        )}
                      </>
                    )}
                  </NavLink>
                )
              })}
          </div>
        ))}
      </nav>

      {/* Bottom Install PWA & User Summary */}
      <div className="space-y-2 border-t border-border p-3">
        {installPrompt && !collapsed && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleInstallPwa()}
            className="w-full justify-start gap-2 bg-[#F4F4F1] text-[#2A2D32] hover:bg-[#EAEAE5]"
          >
            <Download className="size-4 text-[#168C9A]" />
            Install App (PWA)
          </Button>
        )}
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-xl px-2 py-1.5',
            collapsed && 'justify-center px-0'
          )}
        >
          <Avatar className="size-8 border border-[#168C9A]/30">
            <AvatarFallback className="bg-[#168C9A] text-white">
              {user.avatarInitials}
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#2A2D32]">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-[#5A606A]">
                {user.subtitle}
              </p>
            </div>
          )}
          {!collapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={logout}
              className="size-7 shrink-0 text-[#5A606A] hover:bg-[#D32F2F]/10 hover:text-[#D32F2F]"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-border transition-all duration-200 lg:block',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean White Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-white px-4 text-foreground shadow-[0_1px_2px_0_rgba(42,45,50,0.04)] sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              className="border-border bg-white text-foreground hover:bg-secondary lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <span>{ROLE_CONFIG[role].label} Portal</span>
                <span>/</span>
                <span className="truncate font-semibold text-primary">
                  {activeNav?.title ?? 'Dashboard'}
                </span>
              </div>
              <h1 className="truncate font-display text-base font-bold tracking-tight text-foreground sm:text-lg">
                {activeNav?.title ?? 'Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <OfflineStatusBadge syncState={syncState} />

            {/* Role Switcher Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 border-border bg-white text-foreground hover:bg-secondary"
                >
                  <span className="hidden text-muted-foreground sm:inline">
                    Role:
                  </span>
                  <span className="font-semibold text-primary">
                    {ROLE_CONFIG[role].label}
                  </span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>Switch Application Role</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {(Object.keys(ROLE_CONFIG) as UserRole[]).map((roleKey) => {
                  const meta = ROLE_CONFIG[roleKey]
                  return (
                    <DropdownMenuItem
                      key={roleKey}
                      onClick={() => setRole(roleKey)}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-medium">{meta.label}</span>
                        {role === roleKey && (
                          <Badge variant="default" className="text-[10px]">
                            Active
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {meta.description}
                      </span>
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Profile Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full hover:bg-secondary"
                  aria-label="Open profile menu"
                >
                  <Avatar className="size-8 border border-[#168C9A]/50">
                    <AvatarFallback className="bg-[#168C9A] text-white">
                      {user.avatarInitials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">
                      {user.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {user.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/account" className="flex items-center gap-2">
                    <Settings className="size-4" />
                    Account Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={logout}
                  className="text-[#D32F2F] focus:bg-[#D32F2F]/10 focus:text-[#D32F2F]"
                >
                  <LogOut className="size-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Content */}
        <main className="relative flex-1 overflow-x-clip p-4 sm:p-6">
          <LogoWatermark />
          <div className="relative z-10 mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

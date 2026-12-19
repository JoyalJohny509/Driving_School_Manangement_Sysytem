import { lazy, Suspense, useState } from 'react'
import { Navigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Moon,
  Sun,
  Sunrise,
} from 'lucide-react'
import type { TimeOfDayPreset } from '@/components/three/BookingStage3D'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useRole } from '@/context/RoleContext'
import { ApiError, USE_MOCKS } from '@/lib/api/client'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

const BookingStage3D = lazy(
  () => import('@/components/three/BookingStage3D')
)

const DEMO_ROLES: UserRole[] = [
  'office',
  'instructor',
  'learner',
  'parent',
  'owner',
]

export function LoginPage() {
  const { isAuthenticated, role, loginAsDemoRole, loginWithCredentials } =
    useRole()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [vehicleType, setVehicleType] = useState<'car' | 'scooter'>('car')
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayPreset>('midday')
  const [homePickup, setHomePickup] = useState(true)

  if (isAuthenticated) {
    return <Navigate to={ROLE_CONFIG[role].basePath} replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSubmitting(true)
    try {
      await loginWithCredentials(email.trim(), password)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(`${err.code}: ${err.message}`)
      } else {
        setErrorMsg('Unable to sign in. Check your credentials and try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Slim neutral header */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
            <span className="inline-flex size-6 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
              F
            </span>
            <span>FirstGear</span>
          </div>
          <Badge variant={USE_MOCKS ? 'warning' : 'success'}>
            {USE_MOCKS ? 'Demo Mode' : 'Live FastAPI'}
          </Badge>
        </div>
      </header>

      {/* Split screen: Left floating sign-in card, Right full-height 3D showcase */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12">
        {/* Left: Floating Sign-in Card */}
        <div className="lg:col-span-5">
          <div className="mb-6 space-y-2">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Run your driving school in one lane.
            </h1>
            <p className="text-sm text-muted-foreground">
              Conflict-free scheduling, 30-day RTO tracking, GST invoicing, and
              offline instructor sync.
            </p>
          </div>

          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Sign in</CardTitle>
              <CardDescription>
                {USE_MOCKS
                  ? 'Jump straight into any workspace with 1-click role pills.'
                  : 'Enter your email and password to authenticate.'}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              {USE_MOCKS ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {DEMO_ROLES.map((roleKey) => (
                      <Button
                        key={roleKey}
                        type="button"
                        variant={roleKey === 'office' ? 'default' : 'outline'}
                        size="sm"
                        className="rounded-full px-4"
                        onClick={() => loginAsDemoRole(roleKey)}
                      >
                        {ROLE_CONFIG[roleKey].label}
                        <ArrowRight className="size-3.5" />
                      </Button>
                    ))}
                  </div>
                  <div className="divide-y rounded-xl border text-xs">
                    {DEMO_ROLES.map((roleKey) => {
                      const meta = ROLE_CONFIG[roleKey]
                      return (
                        <button
                          key={roleKey}
                          type="button"
                          onClick={() => loginAsDemoRole(roleKey)}
                          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-muted/60"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold">{meta.label}</p>
                            <p className="truncate text-muted-foreground">
                              {meta.description}
                            </p>
                          </div>
                          <ArrowRight className="ml-2 size-3.5 shrink-0 text-muted-foreground" />
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="owner@school.local"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="login-password">Password</Label>
                    <Input
                      id="login-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  {errorMsg && (
                    <div className="flex items-start gap-2 rounded-lg border border-status-conflict/30 bg-status-conflict-muted p-3 text-xs text-status-conflict-foreground">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                  <Button
                    type="submit"
                    className="w-full rounded-lg"
                    disabled={submitting}
                  >
                    <KeyRound className="size-4" />
                    {submitting ? 'Signing in...' : 'Continue'}
                  </Button>
                  <p className="text-center text-[11px] text-muted-foreground">
                    Demo accounts: owner / office / instructor1 / learner1 /
                    parent1 @school.local ·{' '}
                    <span className="font-mono">demo123</span>
                  </p>
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Full-height interactive 3D driving showcase */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-full border bg-card p-1">
              {(['car', 'scooter'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setVehicleType(type)}
                  className={`rounded-full px-4 py-1 text-xs font-semibold capitalize transition-colors ${
                    vehicleType === type
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHomePickup((v) => !v)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  homePickup
                    ? 'border-accent-blue bg-accent-blue text-white'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                }`}
              >
                Home Pick-up
              </button>
              <div className="inline-flex rounded-full border bg-card p-1">
                {(
                  [
                    { id: 'morning', label: '7 AM', icon: Sunrise },
                    { id: 'midday', label: 'Midday', icon: Sun },
                    { id: 'evening', label: '6:30 PM', icon: Moon },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTimeOfDay(id)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      timeOfDay === id
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon className="size-3" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Suspense
            fallback={
              <Skeleton className="h-[420px] w-full rounded-2xl lg:h-[520px]" />
            }
          >
            <BookingStage3D
              vehicleType={vehicleType}
              timeOfDay={timeOfDay}
              homePickup={homePickup}
              label={
                vehicleType === 'car' ? 'KA-01-MN-4100' : 'KA-01-SC-7200'
              }
            />
          </Suspense>
        </div>
      </div>
    </div>
  )
}

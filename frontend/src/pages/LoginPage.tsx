import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, ShieldCheck, UserCheck } from 'lucide-react'
import type { TimeOfDayPreset } from '@/components/three/BookingStage3D'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useRole } from '@/context/RoleContext'
import { ApiError, USE_MOCKS } from '@/lib/api/client'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

const BookingStage3D = lazy(() => import('@/components/three/BookingStage3D'))

const DEMO_ROLES: Array<{ role: UserRole; email: string }> = [
  { role: 'owner', email: 'owner@school.local' },
  { role: 'office', email: 'office@school.local' },
  { role: 'instructor', email: 'instructor1@school.local' },
  { role: 'learner', email: 'learner1@school.local' },
]

function getAutoTimeOfDay(): TimeOfDayPreset {
  const hourStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    hour12: false,
  }).format(new Date())
  const hour = Number.parseInt(hourStr, 10) % 24
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'midday'
  return 'evening'
}

export function LoginPage() {
  const { isAuthenticated, role, loginAsDemoRole, loginWithCredentials, activateAccount } = useRole()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showActivate, setShowActivate] = useState(false)
  const [activateName, setActivateName] = useState('')
  const [activateEmail, setActivateEmail] = useState('')
  const [activatePassword, setActivatePassword] = useState('')
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayPreset>(getAutoTimeOfDay)

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeOfDay(getAutoTimeOfDay())
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  if (isAuthenticated) {
    return <Navigate to={ROLE_CONFIG[role].basePath} replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorCode(null)
    setErrorMsg(null)
    setSubmitting(true)
    try {
      await loginWithCredentials(identifier.trim(), password)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorCode(err.code)
        setErrorMsg(err.message)
      } else {
        setErrorCode('NETWORK_ERROR')
        setErrorMsg('Unable to sign in. Check your connection and try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorCode(null)
    setErrorMsg(null)
    setSubmitting(true)
    try {
      await activateAccount({
        phone: identifier.trim(),
        full_name: activateName.trim(),
        email: activateEmail.trim() || undefined,
        password: activatePassword,
      })
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorCode(err.code)
        setErrorMsg(err.message)
      } else {
        setErrorCode('NETWORK_ERROR')
        setErrorMsg('Could not activate account. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const quickFill = (email: string) => {
    setIdentifier(email)
    setPassword('demo123')
    setErrorCode(null)
    setErrorMsg(null)
    setShowActivate(false)
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
            <span className="inline-flex size-6 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">F</span>
            <span>FirstGear</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={USE_MOCKS ? 'warning' : 'success'}>{USE_MOCKS ? 'Demo Mode' : 'Live FastAPI'}</Badge>
            <Button asChild variant="ghost" size="sm"><Link to="/track">Parent Track</Link></Button>
            <Button asChild variant="outline" size="sm"><Link to="/signup">Learner Sign Up</Link></Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="mb-6 space-y-2">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Run your driving school in one lane.</h1>
            <p className="text-sm text-muted-foreground">Conflict-free scheduling, 30-day RTO tracking, GST invoicing, and offline instructor sync.</p>
          </div>

          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">{showActivate ? 'Activate walk-in account' : 'Sign in'}</CardTitle>
              <CardDescription>
                {showActivate
                  ? 'Demo mode: match your front-desk mobile number and name to set a password.'
                  : USE_MOCKS
                    ? 'Jump straight into any workspace with 1-click role pills.'
                    : 'Enter your email or 10-digit mobile number and password.'}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              {USE_MOCKS ? (
                <div className="flex flex-wrap gap-2">
                  {DEMO_ROLES.map(({ role: roleKey }) => (
                    <Button key={roleKey} type="button" variant={roleKey === 'office' ? 'default' : 'outline'} size="sm" className="rounded-full px-4" onClick={() => loginAsDemoRole(roleKey)}>
                      {ROLE_CONFIG[roleKey].label}
                      <ArrowRight className="size-3.5" />
                    </Button>
                  ))}
                </div>
              ) : showActivate ? (
                <form onSubmit={handleActivate} className="space-y-3.5">
                  <div className="space-y-1.5"><Label htmlFor="act-phone">Registered Mobile Number</Label><Input id="act-phone" required placeholder="9810000001" value={identifier} onChange={(e) => setIdentifier(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label htmlFor="act-name">Full Name (as on front desk)</Label><Input id="act-name" required placeholder="Aditya Nair" value={activateName} onChange={(e) => setActivateName(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label htmlFor="act-email">Email (optional)</Label><Input id="act-email" type="email" placeholder="you@example.com" value={activateEmail} onChange={(e) => setActivateEmail(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label htmlFor="act-password">New Password</Label><Input id="act-password" type="password" required placeholder="8+ chars, 1 letter & 1 number" value={activatePassword} onChange={(e) => setActivatePassword(e.target.value)} /></div>
                  {errorMsg && (
                    <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span>{errorCode ? `${errorCode}: ` : ''}{errorMsg}</span>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => { setShowActivate(false); setErrorCode(null); setErrorMsg(null) }}>Back</Button>
                    <Button type="submit" className="flex-1" disabled={submitting}><UserCheck className="size-4" />{submitting ? 'Activating...' : 'Set password & sign in'}</Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-identifier">Email or mobile number</Label>
                    <Input id="login-identifier" type="text" required autoComplete="username" placeholder="owner@school.local or 9800000001" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="login-password">Password</Label>
                    <div className="relative">
                      <Input id="login-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" placeholder="••••••••" className="pr-10" value={password} onChange={(e) => setPassword(e.target.value)} />
                      <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>
                  {errorMsg && (
                    <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <div>
                          <p className="font-medium">{errorCode ? errorCode.replace(/_/g, ' ') : 'Error'}</p>
                          <p>{errorMsg}</p>
                        </div>
                      </div>
                      {errorCode === 'PASSWORD_NOT_SET' && (
                        <Button type="button" variant="outline" size="sm" className="w-full bg-white text-zinc-900" onClick={() => setShowActivate(true)}>Activate walk-in account</Button>
                      )}
                    </div>
                  )}
                  <Button type="submit" className="w-full rounded-lg" disabled={submitting}>
                    <KeyRound className="size-4" />
                    {submitting ? 'Signing in...' : 'Continue'}
                  </Button>
                  <div className="space-y-2 border-t pt-3">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Demo quick-fill (password: <span className="font-mono">demo123</span>)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {DEMO_ROLES.map(({ role: r, email }) => (
                        <button key={r} type="button" onClick={() => quickFill(email)} className="rounded-md border border-border bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted">
                          {ROLE_CONFIG[r].label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                    <Link to="/signup" className="font-medium text-foreground underline underline-offset-4">Create learner account</Link>
                    <Link to="/track" className="inline-flex items-center gap-1 font-medium text-foreground hover:underline underline-offset-4">
                      <ShieldCheck className="size-3.5 text-emerald-600" />
                      Parent tracking
                    </Link>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Suspense fallback={<Skeleton className="h-[420px] w-full rounded-2xl lg:h-[520px]" />}>
            <BookingStage3D vehicleType="both" timeOfDay={timeOfDay} hideOverlays />
          </Suspense>
        </div>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AlertCircle, Check, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { z } from 'zod'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRole } from '@/context/RoleContext'
import { ApiError, USE_MOCKS } from '@/lib/api/client'
import { ROLE_CONFIG } from '@/types/roles'

const signupSchema = z
  .object({
    full_name: z.string().trim().min(1, 'Full name is required'),
    phone: z
      .string()
      .transform((v) => v.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))
      .refine((v) => v.length === 10, { message: 'INVALID_PHONE: Enter a valid 10-digit mobile number' }),
    email: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), { message: 'Enter a valid email address' }),
    guardian_name: z.string().trim().optional(),
    guardian_phone: z.string().trim().optional(),
    password: z
      .string()
      .min(8, 'WEAK_PASSWORD: Must be at least 8 characters')
      .regex(/[A-Za-z]/, 'WEAK_PASSWORD: Include at least 1 letter')
      .regex(/\d/, 'WEAK_PASSWORD: Include at least 1 number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'PASSWORD_MISMATCH: Passwords do not match',
    path: ['confirmPassword'],
  })

export function SignupPage() {
  const { isAuthenticated, role, signup } = useRole()
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [guardianName, setGuardianName] = useState('')
  const [guardianPhone, setGuardianPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState<{ code: string; message: string; field?: string | null } | null>(null)

  if (isAuthenticated) {
    return <Navigate to={ROLE_CONFIG[role].basePath} replace />
  }

  const hasLen = password.length >= 8
  const hasLetter = /[A-Za-z]/.test(password)
  const hasDigit = /\d/.test(password)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFieldErrors({})
    setServerError(null)
    const parsed = signupSchema.safeParse({
      full_name: fullName,
      phone,
      email: email || undefined,
      guardian_name: guardianName || undefined,
      guardian_phone: guardianPhone || undefined,
      password,
      confirmPassword,
    })
    if (!parsed.success) {
      const errs: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || 'form')
        if (!errs[key]) errs[key] = issue.message
      }
      setFieldErrors(errs)
      return
    }
    setSubmitting(true)
    try {
      await signup({
        role: 'learner',
        full_name: parsed.data.full_name,
        phone: parsed.data.phone,
        email: parsed.data.email || undefined,
        guardian_name: parsed.data.guardian_name || undefined,
        guardian_phone: parsed.data.guardian_phone || undefined,
        password: parsed.data.password,
      })
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError({ code: err.code, message: err.message, field: err.field })
        if (err.field) setFieldErrors((prev) => ({ ...prev, [err.field as string]: err.message }))
      } else {
        setServerError({ code: 'NETWORK_ERROR', message: 'Unable to create account. Check your connection and try again.' })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/login" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
            <span className="inline-flex size-6 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">F</span>
            <span>FirstGear</span>
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant={USE_MOCKS ? 'warning' : 'success'}>{USE_MOCKS ? 'Demo Mode' : 'Live FastAPI'}</Badge>
            <Button asChild variant="outline" size="sm"><Link to="/login">Sign in</Link></Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-10">
        <Card className="w-full shadow-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-xl">Create new user account</CardTitle>
            <CardDescription>
              Staff accounts are created by the owner. Parents don&apos;t need an account — they can{' '}
              <Link to="/track" className="font-medium text-foreground underline underline-offset-4">track progress here</Link>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="signup-name">Full name</Label>
                <Input id="signup-name" required placeholder="Rohan Deshmukh" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                {fieldErrors.full_name && <p className="text-xs text-red-600">{fieldErrors.full_name}</p>}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="signup-phone">Mobile number</Label>
                  <Input id="signup-phone" required inputMode="tel" placeholder="10 digits" value={phone} onChange={(e) => setPhone(e.target.value)} />
                  {fieldErrors.phone && <p className="text-xs text-red-600">{fieldErrors.phone}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-email">Email (optional)</Label>
                  <Input id="signup-email" type="email" placeholder="rohan@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                  {fieldErrors.email && <p className="text-xs text-red-600">{fieldErrors.email}</p>}
                </div>
              </div>
              <div className="grid gap-3 rounded-lg border bg-muted/40 p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="signup-gname" className="text-xs">Guardian Name (optional)</Label>
                  <Input id="signup-gname" placeholder="Parent name" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="signup-gphone" className="text-xs">Guardian Phone (optional)</Label>
                  <Input id="signup-gphone" inputMode="tel" placeholder="For /track access" value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} />
                  {fieldErrors.guardian_phone && <p className="text-xs text-red-600">{fieldErrors.guardian_phone}</p>}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-password">Password</Label>
                <div className="relative">
                  <Input id="signup-password" type={showPassword ? 'text' : 'password'} required placeholder="Create a strong password" className="pr-10" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                  {[
                    { ok: hasLen, label: '8+ chars' },
                    { ok: hasLetter, label: '1 letter' },
                    { ok: hasDigit, label: '1 number' },
                  ].map((req) => (
                    <span key={req.label} className={`inline-flex items-center gap-1 ${req.ok ? 'text-emerald-700' : 'text-muted-foreground'}`}>
                      <Check className="size-3" />
                      {req.label}
                    </span>
                  ))}
                </div>
                {fieldErrors.password && <p className="text-xs text-red-600">{fieldErrors.password}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-confirm">Confirm password</Label>
                <Input id="signup-confirm" type={showPassword ? 'text' : 'password'} required placeholder="Re-enter password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                {fieldErrors.confirmPassword && <p className="text-xs text-red-600">{fieldErrors.confirmPassword}</p>}
              </div>

              {serverError && (
                <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="font-medium">{serverError.code.replace(/_/g, ' ')}</p>
                      <p>{serverError.message}</p>
                    </div>
                  </div>
                  {(serverError.code === 'EMAIL_ALREADY_EXISTS' || serverError.code === 'PHONE_ALREADY_EXISTS') && (
                    <Link to="/login" className="inline-block font-medium text-red-800 underline underline-offset-4">Log in instead →</Link>
                  )}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Creating account...' : 'Create New User Account'}
              </Button>
            </form>
            <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
              <Link to="/login" className="font-medium text-foreground underline underline-offset-4">Sign in</Link>
              <Link to="/track" className="inline-flex items-center gap-1 font-medium text-foreground hover:underline underline-offset-4">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                Track as parent
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

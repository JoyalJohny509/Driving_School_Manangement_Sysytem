import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { DrivingSchoolIllustration } from '@/components/brand/DrivingSchoolIllustration'
import { FirstGearLogo } from '@/components/brand/FirstGearLogo'
import { LogoWatermark } from '@/components/brand/LogoWatermark'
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
import { Select } from '@/components/ui/select'
import { useRole } from '@/context/RoleContext'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

const loginSchema = z.object({
  role: z.enum(['office', 'learner', 'parent', 'instructor', 'owner']),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  rememberMe: z.boolean(),
})

type LoginFormValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const { loginAsRole } = useRole()
  const [showPassword, setShowPassword] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      role: 'office',
      email: ROLE_CONFIG.office.user.email,
      password: 'password123',
      rememberMe: true,
    },
  })

  const handleRoleChange = (nextRole: UserRole) => {
    setValue('role', nextRole)
    setValue('email', ROLE_CONFIG[nextRole].user.email)
    setAuthError(null)
  }

  const onSubmit = (values: LoginFormValues) => {
    setAuthError(null)
    if (values.rememberMe) {
      localStorage.setItem('driveflow_remember_email', values.email)
    } else {
      localStorage.removeItem('driveflow_remember_email')
    }
    loginAsRole(values.role)
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Clean White Top Branding Bar */}
      <header className="border-b border-border bg-white px-4 py-4 text-foreground shadow-[0_1px_2px_0_rgba(42,45,50,0.04)] sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <FirstGearLogo tone="dark" />
          <Badge variant="default" className="font-semibold">
            Road-Ready Platform
          </Badge>
        </div>
      </header>

      <div className="relative overflow-x-clip">
        <LogoWatermark />
        <div className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-16">
        {/* Left Brand Showcase */}
        <div className="space-y-6 lg:col-span-6">
          <div className="space-y-3">
            <p className="font-display text-xs font-extrabold tracking-widest text-[#2A2D32] uppercase">
              FIRSTGEAR DRIVING ACADEMY
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#2A2D32] sm:text-5xl">
              MASTER THE ROAD{' '}
              <span className="inline-block rounded-lg bg-[#2A2D32] px-2.5 py-0.5 text-[#F2B705]">
                WITH CONFIDENCE
              </span>
            </h1>
            <p className="max-w-xl text-base text-[#5A606A]">
              Unified operations for Office staff, Instructors, Learners,
              Parents, and School Owners — built for safety, smart scheduling,
              and offline reliability.
            </p>
          </div>

          {/* Driving Visual Card */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
              <div className="space-y-2">
                <Badge variant="default" className="rounded-full px-3 py-0.5">
                  FirstGear Fleet
                </Badge>
                <p className="text-sm font-semibold text-[#2A2D32]">
                  18 Dual-Control Vehicles · Smart Conflict-Free Scheduling ·
                  Offline-Ready Instructor App
                </p>
                <div className="flex flex-wrap gap-3 pt-1 text-xs text-[#5A606A]">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="size-3.5 text-[#1E8E5A]" />
                    RTO 30-Day Compliance
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="size-3.5 text-[#1E8E5A]" />
                    GST &amp; Govt Fee Split
                  </span>
                </div>
              </div>
              <div className="shrink-0">
                <DrivingSchoolIllustration />
              </div>
            </div>
          </div>

          {/* Quick Role Switcher Pills */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#2A2D32]">
              Quick Demo Access (Select any role):
            </p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(ROLE_CONFIG) as UserRole[]).map((roleKey) => (
                <Button
                  key={roleKey}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-border bg-card text-foreground hover:border-primary hover:bg-secondary"
                  onClick={() => loginAsRole(roleKey)}
                >
                  {ROLE_CONFIG[roleKey].label}
                  <ArrowRight className="size-3.5 text-[#2A2D32]" />
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Login Card */}
        <div className="lg:col-span-6">
          <Card className="mx-auto w-full max-w-md border-border bg-card shadow-md">
            <CardHeader className="space-y-1.5 border-b border-border pb-4">
              <CardTitle className="text-2xl font-bold text-[#2A2D32]">
                Sign In
              </CardTitle>
              <CardDescription>
                Enter your FirstGear credentials to open your role portal.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-role">Portal Role</Label>
                  <Select
                    id="login-role"
                    {...register('role')}
                    onChange={(e) =>
                      handleRoleChange(e.target.value as UserRole)
                    }
                  >
                    {(Object.keys(ROLE_CONFIG) as UserRole[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_CONFIG[r].label} — {ROLE_CONFIG[r].user.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-email">Email Address</Label>
                  <div className="relative overflow-x-clip">
                    <Mail className="pointer-events-none absolute top-2.5 left-3 size-4 text-[#5A606A]" />
                    <Input
                      id="login-email"
                      type="email"
                      className="pl-9"
                      placeholder="name@firstgear.local"
                      aria-invalid={Boolean(errors.email)}
                      {...register('email')}
                    />
                  </div>
                  {errors.email && (
                    <p className="text-xs font-medium text-[#D32F2F]">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <div className="relative overflow-x-clip">
                    <Lock className="pointer-events-none absolute top-2.5 left-3 size-4 text-[#5A606A]" />
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      className="pr-10 pl-9"
                      placeholder="Enter your password"
                      aria-invalid={Boolean(errors.password)}
                      {...register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-2.5 right-3 text-[#5A606A] hover:text-[#2A2D32]"
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-xs font-medium text-[#D32F2F]">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-[#5A606A]">
                    <input
                      type="checkbox"
                      className="size-4 rounded border-input accent-primary"
                      {...register('rememberMe')}
                    />
                    <span>Remember me</span>
                  </label>
                  <span className="font-medium text-[#2A2D32]">
                    Demo Auth Mode
                  </span>
                </div>

                {authError && (
                  <p className="rounded-lg border border-[#D32F2F]/30 bg-[#D32F2F]/10 p-2.5 text-xs text-[#D32F2F]">
                    {authError}
                  </p>
                )}

                <Button
                  type="submit"
                  className="w-full font-bold"
                  disabled={isSubmitting}
                >
                  Sign In to FirstGear
                  <ArrowRight className="size-4" />
                </Button>

                <p className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-[#5A606A]">
                  <ShieldCheck className="size-3.5 text-[#1E8E5A]" />
                  Role-guarded routes; backend JWT validation pending FastAPI
                  auth router.
                </p>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
      </div>
    </div>
  )
}

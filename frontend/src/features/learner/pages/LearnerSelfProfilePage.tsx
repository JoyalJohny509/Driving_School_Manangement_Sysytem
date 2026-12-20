import { useRole } from '@/context/RoleContext'
import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, FileCheck2, IndianRupee, ShieldAlert } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { ErrorState, LoadingState } from '@/components/shared/StateViews'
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
import { Separator } from '@/components/ui/separator'
import {
  useLearnerDashboard,
  useUpdateLearnerProfile,
} from '../hooks/useLearnerQueries'
import {
  learnerProfileUpdateSchema,
  type LearnerProfileUpdateValues,
} from '../schemas'

export function LearnerSelfProfilePage() {
  const { data, isLoading, isError, error, refetch } = useLearnerDashboard()
  const updateProfile = useUpdateLearnerProfile()
  const [savedBanner, setSavedBanner] = useState(false)
  const { user } = useRole()
  const [copiedCode, setCopiedCode] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LearnerProfileUpdateValues>({
    resolver: zodResolver(learnerProfileUpdateSchema),
    defaultValues: {
      phone: '',
      email: '',
      address: '',
      emergencyContact: '',
    },
  })

  useEffect(() => {
    if (!data?.learner) return
    reset({
      phone: data.learner.phone,
      email: data.learner.email,
      address: data.learner.address,
      emergencyContact: data.learner.emergencyContact,
    })
  }, [data?.learner, reset])

  if (isLoading) {
    return <LoadingState rows={5} />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load your profile"
        message="Could not fetch learner profile details. Please retry."
        error={error}
        onRetry={() => void refetch()}
      />
    )
  }

  const { learner, enrollment, payments } = data

  const onSubmit = async (values: LearnerProfileUpdateValues) => {
    setSavedBanner(false)
    setSaveError(null)
    try {
      await updateProfile.mutateAsync(values)
      setSavedBanner(true)
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save profile changes.'
      )
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            My Profile, Documents &amp; Payments
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage your contact information and review your enrollment,
            documents, and fee balance.
          </p>
        </div>
        <Badge variant="outline" className="gap-1">
          <ShieldAlert className="size-3" />
          Scoped to {learner.id}
        </Badge>
      </div>

            {user.progressCode && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <p className="text-sm font-semibold">Parent Progress Tracking Code</p>
              <p className="text-xs text-muted-foreground">
                Share this code and the last 4 digits of your guardian phone number at{' '}
                <span className="font-mono">/track</span>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="px-3 py-1 font-mono text-sm">
                {user.progressCode}
              </Badge>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard?.writeText(user.progressCode ?? '')
                  setCopiedCode(true)
                  window.setTimeout(() => setCopiedCode(false), 2000)
                }}
              >
                {copiedCode ? 'Copied' : 'Copy Code'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Editable Permitted Profile Details */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Personal &amp; Contact Details</CardTitle>
            <CardDescription>
              You may update your phone, email, pickup address, and emergency
              contact.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Full Name (Read-only)</Label>
                  <Input
                    value={learner.fullName}
                    readOnly
                    className="bg-muted/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Enrolled Course (Read-only)</Label>
                  <Input
                    value={learner.enrolledCourse}
                    readOnly
                    className="bg-muted/50"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="self-phone">Phone Number *</Label>
                  <Input
                    id="self-phone"
                    aria-invalid={Boolean(errors.phone)}
                    {...register('phone')}
                  />
                  {errors.phone && (
                    <p className="text-xs text-destructive">
                      {errors.phone.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="self-email">Email Address *</Label>
                  <Input
                    id="self-email"
                    type="email"
                    aria-invalid={Boolean(errors.email)}
                    {...register('email')}
                  />
                  {errors.email && (
                    <p className="text-xs text-destructive">
                      {errors.email.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="self-address">Pickup / Residential Address *</Label>
                <Input
                  id="self-address"
                  aria-invalid={Boolean(errors.address)}
                  {...register('address')}
                />
                {errors.address && (
                  <p className="text-xs text-destructive">
                    {errors.address.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="self-emergency">Emergency Contact *</Label>
                <Input
                  id="self-emergency"
                  aria-invalid={Boolean(errors.emergencyContact)}
                  {...register('emergencyContact')}
                />
                {errors.emergencyContact && (
                  <p className="text-xs text-destructive">
                    {errors.emergencyContact.message}
                  </p>
                )}
              </div>

              {saveError && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                  {saveError}
                </div>
              )}

              {savedBanner && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <CheckCircle2 className="size-4" />
                  Profile contact details updated successfully.
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={isSubmitting || updateProfile.isPending}
                >
                  {updateProfile.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Payment Summary & Documents */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <IndianRupee className="size-4 text-primary" />
                Payment Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Course Fee</span>
                <span className="font-medium tabular-nums">
                  ₹{(enrollment?.totalFee ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Amount Paid</span>
                <span className="tabular-nums">
                  ₹{(enrollment?.paidAmount ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold">
                <span>Outstanding Balance</span>
                <span className="text-amber-700 tabular-nums dark:text-amber-400">
                  ₹{(enrollment?.balance ?? learner.pendingAmount ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <p className="pt-1 text-xs text-muted-foreground">
                {payments.length} installment payment(s) recorded.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileCheck2 className="size-4 text-primary" />
                Uploaded Documents
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {!enrollment || enrollment.documents.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No documents uploaded yet.
                </p>
              ) : (
                enrollment.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{doc.label}</p>
                      <p className="truncate text-muted-foreground">
                        {doc.fileName}
                      </p>
                    </div>
                    <Badge
                      variant={
                        doc.status === 'verified' ? 'success' : 'secondary'
                      }
                      className="capitalize"
                    >
                      {doc.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}


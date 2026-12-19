import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Search, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ProgressSnapshotView, type PublicProgressSnapshot } from '@/features/tracking/ProgressSnapshotView'
import { apiRequest, ApiError } from '@/lib/api/client'

export function TrackProgressPage() {
  const [progressCode, setProgressCode] = useState('')
  const [phoneLast4, setPhoneLast4] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<PublicProgressSnapshot | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSnapshot(null)
    setLoading(true)
    try {
      const data = await apiRequest<PublicProgressSnapshot>('/public/track', {
        method: 'POST',
        body: {
          progress_code: progressCode.trim().toUpperCase(),
          phone_last4: phoneLast4.replace(/\D/g, '').slice(-4),
        },
      })
      setSnapshot(data)
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Could not look up progress right now. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/login" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
            <span className="inline-flex size-6 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">F</span>
            <span>FirstGear</span>
          </Link>
          <Button asChild variant="outline" size="sm"><Link to="/login">Staff / Learner Sign In</Link></Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <Card className="mx-auto max-w-xl shadow-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="flex items-center gap-2 text-xl">
              <ShieldCheck className="size-5 text-emerald-600" />
              Parent Progress Tracker
            </CardTitle>
            <CardDescription>
              No account needed. Enter the student&apos;s progress code (e.g. <span className="font-mono">FG-XXXX-XXXX</span>) and the last 4 digits of the guardian mobile number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-12">
              <div className="space-y-1.5 sm:col-span-6">
                <Label htmlFor="track-code">Progress Code</Label>
                <Input id="track-code" required placeholder="FG-XXXX-XXXX" className="font-mono uppercase" value={progressCode} onChange={(e) => setProgressCode(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="track-last4">Guardian Last 4</Label>
                <Input id="track-last4" required maxLength={4} inputMode="numeric" placeholder="0005" className="font-mono tabular-nums" value={phoneLast4} onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))} />
              </div>
              <div className="flex items-end sm:col-span-3">
                <Button type="submit" className="w-full" disabled={loading}>
                  <Search className="size-4" />
                  {loading ? 'Checking...' : 'Track'}
                </Button>
              </div>
            </form>
            {errorMsg && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {snapshot && <ProgressSnapshotView data={snapshot} />}
      </main>
    </div>
  )
}

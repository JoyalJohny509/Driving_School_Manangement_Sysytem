import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertCircle, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ProgressSnapshotView, type PublicProgressSnapshot } from '@/features/tracking/ProgressSnapshotView'
import { apiRequest, ApiError } from '@/lib/api/client'

export function SharedProgressTokenPage() {
  const { token } = useParams<{ token: string }>()
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<PublicProgressSnapshot | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    setLoading(true)
    setErrorMsg(null)
    apiRequest<PublicProgressSnapshot>(`/public/progress/shared/${encodeURIComponent(token)}`)
      .then((data) => {
        if (active) setSnapshot(data)
      })
      .catch((err) => {
        if (!active) return
        setErrorMsg(
          err instanceof ApiError
            ? `${err.code}: ${err.message}`
            : 'Unable to load this shared progress link.'
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/track" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
            <span className="inline-flex size-6 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">F</span>
            <span>FirstGear</span>
          </Link>
          <Badge variant="success" className="gap-1">
            <ShieldCheck className="size-3.5" />
            Read-only Share Link
          </Badge>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        {loading ? (
          <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">Loading student progress...</CardContent></Card>
        ) : errorMsg ? (
          <Card className="mx-auto max-w-lg">
            <CardContent className="space-y-4 py-8 text-center">
              <AlertCircle className="mx-auto size-8 text-red-600" />
              <p className="text-sm text-red-700">{errorMsg}</p>
              <Button asChild variant="outline"><Link to="/track">Use Progress Code Instead</Link></Button>
            </CardContent>
          </Card>
        ) : snapshot ? (
          <ProgressSnapshotView data={snapshot} />
        ) : null}
      </main>
    </div>
  )
}

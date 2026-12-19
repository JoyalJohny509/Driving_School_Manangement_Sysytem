import { useState } from 'react'
import { CheckCircle2, LogOut, ShieldCheck, Wifi } from 'lucide-react'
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
import { useRole } from '@/context/RoleContext'
import { useOfflineSync } from '@/lib/offline/use-offline-sync'
import { ROLE_CONFIG } from '@/types/roles'

export function AccountSettingsPage() {
  const { role, user, logout } = useRole()
  const { isOnline, pendingCount, syncNow } = useOfflineSync()
  const [saved, setSaved] = useState(false)
  const [emailAlerts, setEmailAlerts] = useState(true)
  const [lessonReminders, setLessonReminders] = useState(true)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">
          Account Settings
        </h2>
        <p className="text-sm text-muted-foreground">
          Manage your FirstGear profile, notification preferences, and offline
          sync status.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Active Session</CardTitle>
            <CardDescription>
              Currently signed in to the {ROLE_CONFIG[role].label} Portal
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Display Name</Label>
              <Input value={user.name} readOnly />
            </div>
            <div className="space-y-1.5">
              <Label>Email Address</Label>
              <Input value={user.email} readOnly />
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <ShieldCheck className="size-4 text-[#1E8E5A]" />
                Assigned Role
              </span>
              <Badge variant="success">{ROLE_CONFIG[role].label}</Badge>
            </div>
            <Button variant="destructive" size="sm" onClick={logout}>
              <LogOut className="size-4" />
              Sign Out
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Notifications &amp; Offline Sync
            </CardTitle>
            <CardDescription>
              Configure reminders and local IndexedDB sync queue
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <label className="flex items-center justify-between rounded-xl border p-3">
              <span>1-Day Lesson Reminders</span>
              <input
                type="checkbox"
                className="size-4 accent-[#168C9A]"
                checked={lessonReminders}
                onChange={(e) => setLessonReminders(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border p-3">
              <span>Licence &amp; Payment Alerts</span>
              <input
                type="checkbox"
                className="size-4 accent-[#168C9A]"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
              />
            </label>

            <div className="flex items-center justify-between rounded-xl border p-3 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Wifi className="size-4 text-[#11151C]" />
                {isOnline ? 'Online' : 'Offline'} · {pendingCount} queued
                note(s)
              </span>
              {pendingCount > 0 && isOnline && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void syncNow()}
                >
                  Sync Now
                </Button>
              )}
            </div>

            {saved && (
              <p className="flex items-center gap-1.5 text-xs text-[#1E8E5A]">
                <CheckCircle2 className="size-4" />
                Preferences saved locally.
              </p>
            )}

            <Button onClick={() => setSaved(true)}>Save Preferences</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}


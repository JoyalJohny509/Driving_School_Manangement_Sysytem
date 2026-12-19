import { Car, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useRole } from '@/context/role-context'
import { ROLE_CONFIG, type UserRole } from '@/types/roles'

export function LoginPage() {
  const { loginAsRole } = useRole()

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Car className="size-6" />
          </div>
          <CardTitle className="text-xl">DriveFlow Sign In</CardTitle>
          <CardDescription>
            Select a role portal to enter the demo workspace. Backend JWT
            authentication (`/auth/login`) is not yet implemented on the
            FastAPI server.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(Object.keys(ROLE_CONFIG) as UserRole[]).map((roleKey) => {
            const meta = ROLE_CONFIG[roleKey]
            return (
              <Button
                key={roleKey}
                variant="outline"
                className="flex h-auto w-full items-center justify-between px-4 py-3 text-left"
                onClick={() => loginAsRole(roleKey)}
              >
                <div>
                  <p className="font-semibold">{meta.label} Portal</p>
                  <p className="text-xs text-muted-foreground">
                    {meta.user.name} · {meta.description}
                  </p>
                </div>
                <Badge variant="secondary">Enter</Badge>
              </Button>
            )
          })}

          <p className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-muted-foreground">
            <ShieldCheck className="size-3.5" />
            Protected routes enforce role isolation in the frontend; backend
            JWT validation will enforce final access control.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}


import { RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { OfflineSyncState } from '@/lib/offline/use-offline-sync'

interface OfflineStatusBadgeProps {
  syncState: OfflineSyncState
}

export function OfflineStatusBadge({ syncState }: OfflineStatusBadgeProps) {
  const { isOnline, pendingCount, isSyncing, syncNow } = syncState

  if (!isOnline) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="warning" className="gap-1.5 px-2.5 py-1">
            <WifiOff className="size-3.5" />
            <span>Offline – Will sync</span>
            {pendingCount > 0 && (
              <span className="ml-0.5 rounded-full bg-warning/25 px-1.5 text-[11px] font-semibold text-warning-foreground">
                {pendingCount}
              </span>
            )}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          Changes are saved locally in IndexedDB and will sync automatically when
          you reconnect.
        </TooltipContent>
      </Tooltip>
    )
  }

  if (isSyncing) {
    return (
      <Badge variant="secondary" className="gap-1.5 px-2.5 py-1">
        <RefreshCw className="size-3.5 animate-spin" />
        <span>Syncing ({pendingCount})...</span>
      </Badge>
    )
  }

  if (pendingCount > 0) {
    return (
      <button
        type="button"
        onClick={() => void syncNow()}
        className="inline-flex items-center"
      >
        <Badge variant="warning" className="cursor-pointer gap-1.5 px-2.5 py-1">
          <RefreshCw className="size-3.5" />
          <span>{pendingCount} queued – Sync now</span>
        </Badge>
      </button>
    )
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="success" className="gap-1.5 px-2.5 py-1">
          <Wifi className="size-3.5" />
          <span className="hidden sm:inline">Online · Synced</span>
          <span className="sm:hidden">Online</span>
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        Connected. Offline cache &amp; sync queue are up to date.
      </TooltipContent>
    </Tooltip>
  )
}


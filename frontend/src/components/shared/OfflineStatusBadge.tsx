import { RefreshCw } from 'lucide-react'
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
          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-warning-border bg-status-warning-muted px-2.5 py-1 text-xs font-medium text-status-warning-foreground">
            <span className="size-1.5 rounded-full bg-status-warning" />
            <span className="hidden sm:inline">
              Offline · Saved on device, will auto-sync
            </span>
            <span className="sm:hidden">Offline</span>
            {pendingCount > 0 && (
              <span className="tabular-nums font-semibold">({pendingCount})</span>
            )}
          </span>
        </TooltipTrigger>
        <TooltipContent>
          Changes are saved locally in IndexedDB and will sync automatically on
          reconnect.
        </TooltipContent>
      </Tooltip>
    )
  }

  if (isSyncing) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
        <RefreshCw className="size-3 animate-spin" />
        <span className="tabular-nums">Syncing ({pendingCount})</span>
      </span>
    )
  }

  if (pendingCount > 0) {
    return (
      <button
        type="button"
        onClick={() => void syncNow()}
        className="inline-flex items-center gap-1.5 rounded-full border border-status-warning-border bg-status-warning-muted px-2.5 py-1 text-xs font-medium text-status-warning-foreground transition-opacity hover:opacity-90"
      >
        <RefreshCw className="size-3" />
        <span className="tabular-nums">{pendingCount} queued</span>
      </button>
    )
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-muted-foreground">
          <span className="size-1.5 rounded-full bg-status-ready" />
          <span className="hidden sm:inline">Online · All notes synced</span>
          <span className="sm:hidden">Online</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>
        Connected. Offline cache &amp; sync queue are up to date.
      </TooltipContent>
    </Tooltip>
  )
}

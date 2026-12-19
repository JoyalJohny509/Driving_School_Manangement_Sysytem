import { USE_MOCK_API } from './client'

export interface RealtimeSubscriptionOptions<T> {
  ssePath: string
  pollFn: () => Promise<T>
  onMessage: (data: T) => void
  onError?: (error: unknown) => void
  pollIntervalMs?: number
}

/**
 * Subscribes to FastAPI Server-Sent Events (SSE) and automatically falls back
 * to short polling if EventSource fails or is unsupported.
 */
export function subscribeWithFallback<T>({
  ssePath,
  pollFn,
  onMessage,
  onError,
  pollIntervalMs = 5000,
}: RealtimeSubscriptionOptions<T>): () => void {
  if (USE_MOCK_API) {
    return () => {}
  }

  let closed = false
  let pollTimer: number | null = null
  let eventSource: EventSource | null = null

  const startPolling = () => {
    if (closed || pollTimer !== null) return
    const runPoll = async () => {
      if (closed) return
      try {
        const data = await pollFn()
        if (!closed) onMessage(data)
      } catch (err) {
        onError?.(err)
      }
    }
    void runPoll()
    pollTimer = window.setInterval(() => {
      void runPoll()
    }, pollIntervalMs)
  }

  if (typeof EventSource !== 'undefined') {
    const baseUrl =
      import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'
    const normalizedPath = ssePath.startsWith('/') ? ssePath : `/${ssePath}`
    eventSource = new EventSource(`${baseUrl}${normalizedPath}`)

    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as T
        onMessage(parsed)
      } catch (err) {
        onError?.(err)
      }
    }

    eventSource.onerror = () => {
      eventSource?.close()
      eventSource = null
      startPolling()
    }
  } else {
    startPolling()
  }

  return () => {
    closed = true
    eventSource?.close()
    if (pollTimer !== null) {
      window.clearInterval(pollTimer)
    }
  }
}


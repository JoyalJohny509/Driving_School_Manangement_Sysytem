export class ApiError extends Error {
  status: number
  code?: string
  details?: unknown

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  idempotencyKey?: string
  params?: Record<string, string | number | boolean | undefined>
}

export interface BackendHealthResponse {
  status: 'ok' | 'degraded'
  db: string
  db_timezone: string | null
  app_timezone: string
}

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'

export const USE_MOCK_API =
  (import.meta.env.VITE_USE_MOCK_API ?? 'true') === 'true'

const TOKEN_STORAGE_KEY = 'driveflow_access_token'

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setAuthToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token)
}

export function clearAuthToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY)
}

function getApiOrigin(): string {
  try {
    return new URL(API_BASE_URL, window.location.origin).origin
  } catch {
    return 'http://localhost:8000'
  }
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined>
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = new URL(`${API_BASE_URL}${normalizedPath}`, window.location.origin)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value))
      }
    }
  }
  return url.toString()
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  options: ApiRequestOptions = {}
): Promise<T> {
  if (USE_MOCK_API) {
    // Mock mode allows offline/UI development until FastAPI endpoints are wired
    return Promise.resolve({} as T)
  }

  const { idempotencyKey, params, headers, ...rest } = options
  const mergedHeaders = new Headers(headers)
  mergedHeaders.set('Accept', 'application/json')

  const token = getAuthToken()
  if (token && !mergedHeaders.has('Authorization')) {
    mergedHeaders.set('Authorization', `Bearer ${token}`)
  }

  if (body !== undefined && !(body instanceof FormData)) {
    mergedHeaders.set('Content-Type', 'application/json')
  }
  if (idempotencyKey) {
    mergedHeaders.set('X-Idempotency-Key', idempotencyKey)
  }

  const response = await fetch(buildUrl(path, params), {
    method,
    headers: mergedHeaders,
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
    ...rest,
  })

  if (!response.ok) {
    if (response.status === 401) {
      clearAuthToken()
    }
    let errorData: { detail?: string; code?: string } | undefined
    try {
      errorData = (await response.json()) as { detail?: string; code?: string }
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiError(
      errorData?.detail ?? `Request failed with status ${response.status}`,
      response.status,
      errorData?.code,
      errorData
    )
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

/**
 * Checks the live FastAPI `/health` endpoint (implemented in `backend/app/main.py`).
 */
export async function checkBackendHealth(): Promise<BackendHealthResponse> {
  const response = await fetch(`${getApiOrigin()}/health`, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new ApiError(
      `Health check failed with status ${response.status}`,
      response.status
    )
  }
  return (await response.json()) as BackendHealthResponse
}

export const apiClient = {
  get: <T>(path: string, options?: ApiRequestOptions) =>
    request<T>('GET', path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    request<T>('POST', path, body, options),
  put: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    request<T>('PUT', path, body, options),
  patch: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    request<T>('PATCH', path, body, options),
  delete: <T>(path: string, options?: ApiRequestOptions) =>
    request<T>('DELETE', path, undefined, options),
}

export class ApiError extends Error {
  status: number
  code: string
  field?: string | null
  details?: unknown

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
    field?: string | null
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.field = field ?? null
    this.details = details
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  method?: string
  body?: unknown
  idempotencyKey?: string
  params?: Record<string, string | number | boolean | undefined>
}

export const TOKEN_STORAGE_KEY = 'driveflow_access_token'

export interface BackendHealthResponse {
  status: 'ok' | 'degraded'
  db?: string
  database?: string
  db_timezone?: string | null
  app_timezone?: string
}

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'

export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true'
export const USE_MOCK_API = USE_MOCKS

export const BASE_URL = (
  import.meta.env.VITE_API_URL || API_BASE_URL
).replace(/\/$/, '')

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

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined>
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = new URL(`${BASE_URL}${normalizedPath}`, window.location.origin)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value))
      }
    }
  }
  return url.toString()
}

interface BackendErrorPayload {
  code?: string
  error?: string
  field?: string | null
  detail?: string | Array<{ loc?: Array<string | number>; msg?: string }>
  fields?: Array<{ field?: string; message?: string }>
  message?: string
}

function parseErrorPayload(
  status: number,
  payload?: BackendErrorPayload
): { code: string; message: string; field: string | null } {
  const fieldDetails =
    Array.isArray(payload?.fields) && payload.fields.length > 0
      ? payload.fields
          .map((f) => (f.field ? `${f.field}: ${f.message}` : f.message))
          .filter(Boolean)
          .join('; ')
      : undefined

  const rawDetail =
    typeof payload?.detail === 'string'
      ? payload.detail
      : Array.isArray(payload?.detail)
        ? payload.detail
            .map((d) => {
              const loc = Array.isArray(d?.loc)
                ? d.loc.filter((x) => x !== 'body').join('.')
                : ''
              return loc && d?.msg ? `${loc}: ${d.msg}` : d?.msg
            })
            .filter(Boolean)
            .join('; ')
        : undefined

  const message =
    payload?.message ||
    fieldDetails ||
    rawDetail ||
    payload?.error ||
    `Request failed with status ${status}`

  const field =
    payload?.field ??
    (Array.isArray(payload?.fields) && payload.fields[0]?.field
      ? payload.fields[0].field
      : null)

  let code = payload?.code || payload?.error || 'API_ERROR'
  const lowerMsg = message.toLowerCase()

  if (code === 'INSTRUCTOR_CONFLICT' || code === 'VEHICLE_CONFLICT' || code === 'BOOKING_CONFLICT') {
    code = 'SLOT_TAKEN'
  } else if (code === 'INVALID_LICENCE_UPDATE') {
    if (lowerMsg.includes('6-month') || lowerMsg.includes('expir')) {
      code = 'LL_EXPIRED'
    } else if (lowerMsg.includes('30') || lowerMsg.includes('earliest_test_date')) {
      code = 'LL_WAITING_RULE_VIOLATION'
    }
  } else if (code === 'DUPLICATE_INVOICE' || code === 'DUPLICATE_VEHICLE' || code === 'DUPLICATE_NOTE') {
    code = 'DUPLICATE_RESOURCE'
  }

  if (status === 409 && code === 'API_ERROR') {
    code =
      lowerMsg.includes('slot') ||
      lowerMsg.includes('overlap') ||
      lowerMsg.includes('23p01') ||
      lowerMsg.includes('exclusion')
        ? 'SLOT_TAKEN'
        : 'CONFLICT'
  } else if (status === 422 && code === 'API_ERROR') {
    if (lowerMsg.includes('6-month') || lowerMsg.includes('6 month') || lowerMsg.includes('ll_expiry') || lowerMsg.includes('ll expired')) {
      code = 'LL_EXPIRED'
    } else if (lowerMsg.includes('30-day') || lowerMsg.includes('30 day') || lowerMsg.includes('earliest_test_date')) {
      code = 'LL_WAITING_RULE_VIOLATION'
    } else {
      code = 'VALIDATION_ERROR'
    }
  } else if (status === 401 && code === 'API_ERROR') {
    code = 'UNAUTHORIZED'
  } else if (status === 403 && code === 'API_ERROR') {
    code = 'FORBIDDEN'
  } else if (status === 404 && code === 'API_ERROR') {
    code = 'NOT_FOUND'
  }

  return { code, message, field }
}

const AUTH_EXEMPT_PATHS = ['/auth/login', '/auth/signup', '/auth/activate', '/public/']

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { method = 'GET', body, idempotencyKey, params, headers, ...rest } = options
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const mergedHeaders = new Headers(headers)
  mergedHeaders.set('Accept', 'application/json')

  const isPublicCall = normalizedPath.startsWith('/public/')
  const token = isPublicCall ? null : getAuthToken()
  if (token && !mergedHeaders.has('Authorization')) {
    mergedHeaders.set('Authorization', `Bearer ${token}`)
  }
  if (body !== undefined && !(body instanceof FormData)) {
    mergedHeaders.set('Content-Type', 'application/json')
  }
  if (idempotencyKey) {
    mergedHeaders.set('X-Idempotency-Key', idempotencyKey)
  }

  const response = await fetch(buildUrl(normalizedPath, params), {
    method,
    headers: mergedHeaders,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    ...rest,
  })

  if (!response.ok) {
    const isExempt = AUTH_EXEMPT_PATHS.some((p) => normalizedPath.startsWith(p))
    if (response.status === 401 && !isExempt) {
      clearAuthToken()
      localStorage.setItem('driveflow_authenticated', 'false')
      localStorage.removeItem('driveflow_auth_user')
      if (
        typeof window !== 'undefined' &&
        !['/login', '/signup', '/track'].includes(window.location.pathname) &&
        !window.location.pathname.startsWith('/progress/')
      ) {
        window.location.href = '/login'
      }
    }
    let payload: BackendErrorPayload | undefined
    try {
      payload = (await response.json()) as BackendErrorPayload
    } catch {
      // Non-JSON error response
    }
    const { code, message, field } = parseErrorPayload(response.status, payload)
    throw new ApiError(response.status, code, message, payload, field)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

export async function checkBackendHealth(): Promise<BackendHealthResponse> {
  const response = await fetch(`${BASE_URL}/health`, { headers: { Accept: 'application/json' } })
  if (!response.ok) {
    throw new ApiError(response.status, 'HEALTH_CHECK_FAILED', `Health check failed with status ${response.status}`)
  }
  return (await response.json()) as BackendHealthResponse
}

export const apiClient = {
  get: <T>(path: string, options?: ApiRequestOptions) =>
    USE_MOCKS ? Promise.resolve({} as T) : apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    USE_MOCKS ? Promise.resolve({} as T) : apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    USE_MOCKS ? Promise.resolve({} as T) : apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    USE_MOCKS ? Promise.resolve({} as T) : apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: ApiRequestOptions) =>
    USE_MOCKS ? Promise.resolve({} as T) : apiRequest<T>(path, { ...options, method: 'DELETE' }),
}

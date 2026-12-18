export const API_BASE_URL = '/api'

let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

type ApiRequestOptions = {
  method?: string
  token?: string
  body?: unknown
  signal?: AbortSignal
}

export class ApiError extends Error {
  status: number

  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

function readMessage(payload: unknown, status: number): string {
  if (status === 502 || status === 503 || status === 504) {
    return 'El servidor se está iniciando o no respondió a tiempo. Esperá unos segundos y volvé a intentar.'
  }
  if (typeof payload === 'string' && payload.trim()) return payload
  if (payload && typeof payload === 'object') {
    const data = payload as Record<string, unknown>
    for (const key of ['message', 'mensaje', 'detail', 'error']) {
      if (typeof data[key] === 'string' && data[key]) return data[key] as string
    }
  }
  if (status === 401) return 'La sesión venció o no tenés autorización. Iniciá sesión nuevamente.'
  if (status === 403) return 'Tu usuario no tiene permisos para realizar esta acción.'
  if (status === 404) return 'No se encontró el recurso solicitado.'
  return `La API respondió con el estado ${status}.`
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', token, body, signal } = options
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token.replace(/^Bearer\s+/i, '')}`

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: isFormData ? body as FormData : JSON.stringify(body) } : {}),
      ...(signal ? { signal } : {}),
    })
  } catch (failure) {
    if (failure instanceof DOMException && failure.name === 'AbortError') throw failure
    throw new Error('No se pudo conectar con el servidor. Verificá que el backend esté en funcionamiento.')
  }

  const raw = await response.text()
  let payload: unknown = null
  if (raw) {
    try {
      payload = JSON.parse(raw)
    } catch {
      payload = raw
    }
  }
  if (!response.ok) {
    if (response.status === 401 && token && unauthorizedHandler) {
      unauthorizedHandler()
    }
    const code = payload && typeof payload === 'object' && 'code' in payload && typeof payload.code === 'string'
      ? payload.code : undefined
    throw new ApiError(readMessage(payload, response.status), response.status, code)
  }
  return payload as T
}

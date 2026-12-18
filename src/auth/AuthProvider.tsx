import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiRequest, setUnauthorizedHandler } from '../lib/api'
import { AUTH_SESSION_KEY, AuthContext, type AppRole, type AuthSession } from './context'
import { normalizeRole, roleFromToken, subjectFromToken } from './role'

type LoginResponse = {
  token: string
  tokenType: string
  expiresIn: number
  role: AppRole
}

function readStoredSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as AuthSession
    const normalizedRole = normalizeRole(stored.role) ?? (stored.token ? roleFromToken(stored.token) : null)
    if (!stored.token || !stored.username || !normalizedRole
      || !Number.isFinite(stored.expiresAt) || stored.expiresAt <= Date.now()) {
      sessionStorage.removeItem(AUTH_SESSION_KEY)
      return null
    }
    return { ...stored, role: normalizedRole }
  } catch {
    sessionStorage.removeItem(AUTH_SESSION_KEY)
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(readStoredSession)

  const logout = useCallback(() => {
    sessionStorage.removeItem(AUTH_SESSION_KEY)
    setSession(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const login = useCallback(async (usernameOrEmail: string, password: string): Promise<AppRole> => {
    const response = await apiRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { usernameOrEmail, password },
    })
    const role = normalizeRole(response.role) ?? roleFromToken(response.token)
    if (!response.token || !role
      || !Number.isFinite(response.expiresIn) || response.expiresIn <= 0) {
      throw new Error('El backend respondió sin un token de sesión válido.')
    }
    const username = subjectFromToken(response.token) ?? usernameOrEmail.trim()
    setSession({
      token: response.token,
      tokenType: response.tokenType || 'Bearer',
      username,
      role,
      expiresAt: Date.now() + response.expiresIn * 1000,
    })
    return role
  }, [])

  useEffect(() => {
    if (!session) {
      sessionStorage.removeItem(AUTH_SESSION_KEY)
      return
    }
    sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session))
    const remaining = Math.max(0, session.expiresAt - Date.now())
    const timer = window.setTimeout(logout, remaining)
    return () => window.clearTimeout(timer)
  }, [session, logout])

  const value = useMemo(() => ({ session, login, logout }), [session, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

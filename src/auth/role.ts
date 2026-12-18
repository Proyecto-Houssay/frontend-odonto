export type UserRole = 'ADMINISTRADOR' | 'ODONTOLOGO' | 'RECEPCIONISTA' | 'PACIENTE'

export const ROLES: UserRole[] = ['ADMINISTRADOR', 'ODONTOLOGO', 'RECEPCIONISTA', 'PACIENTE']

export function normalizeRole(raw: unknown): UserRole | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().toUpperCase().replace(/^ROLE_/, '')
  return ROLES.includes(normalized as UserRole) ? normalized as UserRole : null
}

// UI routing only. The backend must enforce every authorization decision.
export function roleFromToken(token: string): UserRole | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown }
    return normalizeRole(decoded.role)
  } catch {
    return null
  }
}

export function subjectFromToken(token: string): string | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: unknown }
    return typeof decoded.sub === 'string' && decoded.sub.trim() ? decoded.sub.trim() : null
  } catch {
    return null
  }
}

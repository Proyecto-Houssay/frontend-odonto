import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import { AlertTriangle, Bell, CalendarClock, Check, CheckCheck, LoaderCircle, Video, X } from 'lucide-react'
import { AuthContext } from '../../auth/context'
import { roleFromToken } from '../../auth/role'

type Turno = { id: number; fecha: string; hora: string; estado?: string; odontologo?: { nombre?: string; apellido?: string } }
type Telecita = { turnoId: number; fecha: string; hora: string; estadoTurno?: string; odontologoNombre?: string }
type SolicitudTriaje = {
  id: number
  pacienteNombre?: string
  motivoConsulta?: string
  prioridadEfectiva?: string
  estadoValidacion?: string
  signosAlarma?: boolean
  estado?: string
}
type AvisoTurno = { id: string; kind: 'turno'; fecha: Date; tele: boolean; profesional: string; leido: boolean }
type AvisoUrgencia = { id: string; kind: 'urgencia'; solicitudId: number; paciente: string; motivo: string; leido: boolean }
type Aviso = AvisoTurno | AvisoUrgencia

const DIA = 24 * 60 * 60 * 1000
const READ_KEY = 'novadent.notifications.read'

function key(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function leidos() {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(READ_KEY) || '[]') as string[])
  } catch {
    return new Set<string>()
  }
}

function resolveStoredSession(): { token: string; role: string } {
  try {
    const saved = JSON.parse(sessionStorage.getItem('novadent.auth.session') || '{}') as { token?: string; role?: string }
    const token = saved.token?.replace(/^Bearer\s+/i, '').trim() || ''
    return { token, role: saved.role || roleFromToken(token) || '' }
  } catch {
    return { token: '', role: '' }
  }
}

function formatCountdown(target: Date, now: Date): string {
  const diffMin = Math.round((target.getTime() - now.getTime()) / 60_000)
  if (diffMin <= 1) return 'Ahora'
  if (diffMin < 60) return `En ${diffMin} min`
  const hours = Math.floor(diffMin / 60)
  const mins = diffMin % 60
  if (hours < 24) return mins > 0 ? `En ${hours} h ${mins} m` : `En ${hours} h`
  return 'En 24 h'
}

function NavActionLink({ to, onClick, className, children }: { to: string; onClick: () => void; className: string; children: React.ReactNode }) {
  const inRouter = useInRouterContext()
  if (inRouter) {
    return (
      <Link to={to} onClick={onClick} className={className}>
        {children}
      </Link>
    )
  }
  return (
    <a href={to} onClick={onClick} className={className}>
      {children}
    </a>
  )
}

export function NotificationCenter() {
  const auth = useContext(AuthContext)
  const stored = resolveStoredSession()
  const token = (auth?.session?.token || stored.token).replace(/^Bearer\s+/i, '').trim()
  const role = (auth?.session?.role || roleFromToken(token) || stored.role || '').toUpperCase()
  const isStaff = role === 'ADMINISTRADOR' || role === 'ODONTOLOGO' || role === 'RECEPCIONISTA'

  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [readIds, setReadIds] = useState(leidos)
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const containerRef = useRef<HTMLDivElement>(null)

  const cargar = useCallback(async () => {
    if (!token) {
      setAvisos([])
      setError('')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    const ahora = new Date()
    const hasta = new Date(ahora.getTime() + 2 * DIA)
    const headers: HeadersInit = {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    }

    const [turnos, virtuales, triajes] = await Promise.allSettled([
      fetch('/api/turnos', { headers }),
      fetch(`/api/teletriaje/citas/agenda?desde=${key(ahora)}&hasta=${key(hasta)}`, { headers }),
      isStaff ? fetch('/api/teletriaje/solicitudes', { headers }) : Promise.resolve(null),
    ])

    try {
      const comunes = turnos.status === 'fulfilled' && turnos.value.ok ? ((await turnos.value.json()) as Turno[]) : []
      const tele = virtuales.status === 'fulfilled' && virtuales.value.ok ? ((await virtuales.value.json()) as Telecita[]) : []
      const solicitudes =
        triajes.status === 'fulfilled' && triajes.value && triajes.value.ok
          ? ((await triajes.value.json()) as SolicitudTriaje[])
          : []

      if (turnos.status !== 'fulfilled' || !turnos.value.ok) {
        if (virtuales.status !== 'fulfilled' || !virtuales.value.ok) {
          throw new Error('No se pudo consultar la agenda. Iniciá sesión e intentá de nuevo.')
        }
      }

      const readSnapshot = leidos()

      const urgencias: AvisoUrgencia[] = (Array.isArray(solicitudes) ? solicitudes : [])
        .filter((sol) => {
          const prio = (sol.prioridadEfectiva || '').toUpperCase()
          const pendienteValidacion = (sol.estadoValidacion || '').toUpperCase() !== 'VALIDADA'
          const activa = !/cancel|cerrad|reservad/i.test(sol.estado || '')
          return activa && (prio === 'ROJO' || Boolean(sol.signosAlarma)) && pendienteValidacion
        })
        .map((sol) => ({
          id: `triaje-rojo-${sol.id}`,
          kind: 'urgencia',
          solicitudId: sol.id,
          paciente: sol.pacienteNombre || `Paciente #${sol.id}`,
          motivo: sol.motivoConsulta || 'Consulta urgente sin validar',
          leido: readSnapshot.has(`triaje-rojo-${sol.id}`),
        }))

      const idsTele = new Set(tele.map((item) => item.turnoId))
      const candidatos = [
        ...comunes
          .filter((item) => !idsTele.has(item.id))
          .map((item) => ({
            id: `turno-${item.id}-${item.fecha}-${item.hora}`,
            fecha: item.fecha,
            hora: item.hora,
            tele: false,
            profesional: [item.odontologo?.nombre, item.odontologo?.apellido].filter(Boolean).join(' ') || 'equipo odontológico',
            estado: item.estado,
          })),
        ...tele.map((item) => ({
          id: `tele-${item.turnoId}-${item.fecha}-${item.hora}`,
          fecha: item.fecha,
          hora: item.hora,
          tele: true,
          profesional: item.odontologoNombre || 'equipo odontológico',
          estado: item.estadoTurno,
        })),
      ]

      const proximosTurnos: AvisoTurno[] = candidatos
        .flatMap((item) => {
          if (/cancel|anulad|complet|atendid/i.test(item.estado || '')) return []
          const fecha = new Date(`${item.fecha}T${item.hora.slice(0, 8)}`)
          const restante = fecha.getTime() - ahora.getTime()
          if (Number.isNaN(fecha.getTime()) || restante < 0 || restante > DIA) return []
          return [
            {
              id: item.id,
              kind: 'turno' as const,
              fecha,
              tele: item.tele,
              profesional: item.profesional,
              leido: readSnapshot.has(item.id),
            },
          ]
        })
        .sort((a, b) => a.fecha.getTime() - b.fecha.getTime())

      setAvisos([...urgencias, ...proximosTurnos])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo consultar la agenda.')
      setAvisos([])
    } finally {
      setLoading(false)
    }
  }, [token, isStaff])

  useEffect(() => {
    void cargar()
    if (!token) return undefined
    const timer = window.setInterval(() => void cargar(), 5 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [cargar, token])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  const urgencias = avisos.filter((aviso): aviso is AvisoUrgencia => aviso.kind === 'urgencia')
  const turnosProximos = avisos.filter((aviso): aviso is AvisoTurno => aviso.kind === 'turno')
  const noLeidos = avisos.filter((aviso) => !readIds.has(aviso.id)).length
  const ahora = new Date()

  const marcar = (ids: string[]) => {
    const actualizados = new Set([...readIds, ...ids])
    setReadIds(actualizados)
    sessionStorage.setItem(READ_KEY, JSON.stringify([...actualizados]))
    setAvisos((actuales) => actuales.map((aviso) => ({ ...aviso, leido: actualizados.has(aviso.id) })))
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={noLeidos ? `Notificaciones, ${noLeidos} sin leer` : 'Notificaciones'}
        aria-expanded={open}
        className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <Bell className="h-5 w-5" />
        {noLeidos > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {noLeidos > 9 ? '9+' : noLeidos}
          </span>
        )}
      </button>
      {open && (
        <section
          role="dialog"
          aria-label="Notificaciones de turnos y teletriaje"
          className="absolute right-0 top-12 z-50 w-[min(25rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        >
          <header className="flex items-center justify-between border-b p-4">
            <div>
              <h2 className="font-bold">Centro de alertas</h2>
              <p className="text-xs text-slate-500">Turnos (24 h) y teletriajes urgentes sin validar</p>
            </div>
            <div className="flex gap-1">
              {noLeidos > 0 && (
                <button
                  type="button"
                  onClick={() => marcar(avisos.map((aviso) => aviso.id))}
                  aria-label="Marcar todas como leídas"
                  className="rounded-lg p-2 text-blue-700 hover:bg-blue-50"
                >
                  <CheckCheck size={17} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar notificaciones"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={17} />
              </button>
            </div>
          </header>

          {loading && !avisos.length ? (
            <div className="flex items-center gap-2 p-5 text-sm text-slate-500">
              <LoaderCircle className="animate-spin" size={17} />
              Consultando agenda y teletriaje…
            </div>
          ) : error ? (
            <div role="status" className="p-4 text-sm text-amber-800">
              {error}
              <button type="button" onClick={() => void cargar()} className="ml-2 font-semibold underline">
                Reintentar
              </button>
            </div>
          ) : avisos.length ? (
            <div className="max-h-[min(62vh,29rem)] overflow-y-auto divide-y">
              {urgencias.length > 0 && (
                <div>
                  <div className="bg-rose-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-rose-800">
                    Teletriaje ROJO · Pendiente de validación ({urgencias.length})
                  </div>
                  <ul className="divide-y">
                    {urgencias.map((aviso) => (
                      <li key={aviso.id} className={`p-4 ${readIds.has(aviso.id) ? '' : 'bg-rose-50/50'}`}>
                        <div className="flex items-start gap-3">
                          <span className="rounded-lg bg-rose-100 p-2 text-rose-700">
                            <AlertTriangle size={17} />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate font-semibold text-slate-900">{aviso.paciente}</p>
                              <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                ROJO
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{aviso.motivo}</p>
                            <div className="mt-2.5 flex justify-between">
                              <NavActionLink to="/teletriaje" onClick={() => setOpen(false)} className="text-xs font-bold text-rose-700 hover:underline">
                                Validar en Teletriaje
                              </NavActionLink>
                              {!readIds.has(aviso.id) && (
                                <button
                                  type="button"
                                  onClick={() => marcar([aviso.id])}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600"
                                >
                                  <Check size={13} />
                                  Leída
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {turnosProximos.length > 0 && (
                <div>
                  <div className="bg-slate-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Próximas 24 horas ({turnosProximos.length})
                  </div>
                  <ul className="divide-y">
                    {turnosProximos.map((aviso) => (
                      <li key={aviso.id} className={`p-4 ${readIds.has(aviso.id) ? '' : 'bg-blue-50/70'}`}>
                        <div className="flex items-start gap-3">
                          <span className={`rounded-lg p-2 ${aviso.tele ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-blue-700'}`}>
                            {aviso.tele ? <Video size={17} /> : <CalendarClock size={17} />}
                          </span>
                          <div className="flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-semibold">{aviso.tele ? 'Teleconsulta' : 'Turno odontológico'}</p>
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                                {formatCountdown(aviso.fecha, ahora)}
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-slate-600">
                              {new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'short' }).format(aviso.fecha)} ·{' '}
                              {new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(aviso.fecha)}
                            </p>
                            <p className="text-xs text-slate-500">Profesional: {aviso.profesional}</p>
                            <div className="mt-3 flex justify-between">
                              <NavActionLink to="/turnos" onClick={() => setOpen(false)} className="text-xs font-bold text-blue-700 hover:underline">
                                Ver agenda
                              </NavActionLink>
                              {!readIds.has(aviso.id) && (
                                <button
                                  type="button"
                                  onClick={() => marcar([aviso.id])}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600"
                                >
                                  <Check size={13} />
                                  Leída
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="p-6 text-center">
              <CheckCheck className="mx-auto text-emerald-700" />
              <p className="mt-2 text-sm font-semibold">Todo al día</p>
              <p className="text-xs text-slate-500">No hay turnos dentro de las próximas 24 horas ni urgencias sin validar.</p>
            </div>
          )}

          <footer className="border-t px-4 py-3 text-[11px] leading-4 text-slate-500">
            Se actualiza automáticamente mientras la app está abierta. Presioná Esc para cerrar.
          </footer>
        </section>
      )}
    </div>
  )
}

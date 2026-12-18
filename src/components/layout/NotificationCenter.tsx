import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CalendarClock, Check, CheckCheck, LoaderCircle, Video, X } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import { apiRequest } from '../../lib/api'

type Turno = { id: number; fecha: string; hora: string; estado?: string; odontologo?: { nombre?: string; apellido?: string } }
type Telecita = { turnoId: number; fecha: string; hora: string; estadoTurno?: string; odontologoNombre?: string }
type Aviso = { id: string; fecha: Date; tele: boolean; profesional: string; leido: boolean }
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

export function NotificationCenter() {
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [readIds, setReadIds] = useState(leidos)
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const containerRef = useRef<HTMLDivElement>(null)

  const cargar = useCallback(async (signal?: AbortSignal) => {
    if (!session?.token) {
      setLoading(false)
      setAvisos([])
      return
    }
    setLoading(true)
    setError('')
    const ahora = new Date()
    const hasta = new Date(ahora.getTime() + 2 * DIA)
    const [turnos, virtuales] = await Promise.allSettled([
      apiRequest<Turno[]>('/turnos', { token: session.token, signal }),
      apiRequest<Telecita[]>(`/teletriaje/citas/agenda?desde=${key(ahora)}&hasta=${key(hasta)}`, { token: session.token, signal }),
    ])
    if (signal?.aborted) return
    try {
      const comunes = turnos.status === 'fulfilled' && Array.isArray(turnos.value) ? turnos.value : []
      const tele = virtuales.status === 'fulfilled' && Array.isArray(virtuales.value) ? virtuales.value : []
      if (turnos.status !== 'fulfilled' && virtuales.status !== 'fulfilled') {
        throw new Error('No se pudo consultar la agenda. Iniciá sesión e intentá de nuevo.')
      }
      const idsTele = new Set(tele.map(item => item.turnoId))
      const candidatos = [
        ...comunes
          .filter(item => !idsTele.has(item.id))
          .map(item => ({
            id: `turno-${item.id}-${item.fecha}-${item.hora}`,
            fecha: item.fecha,
            hora: item.hora,
            tele: false,
            profesional: [item.odontologo?.nombre, item.odontologo?.apellido].filter(Boolean).join(' ') || 'equipo odontológico',
            estado: item.estado,
          })),
        ...tele.map(item => ({
          id: `tele-${item.turnoId}-${item.fecha}-${item.hora}`,
          fecha: item.fecha,
          hora: item.hora,
          tele: true,
          profesional: item.odontologoNombre || 'equipo odontológico',
          estado: item.estadoTurno,
        })),
      ]
      const nuevos = candidatos
        .flatMap(item => {
          if (/cancel|anulad|complet|atendid/i.test(item.estado || '')) return []
          const fecha = new Date(`${item.fecha}T${item.hora.slice(0, 8)}`)
          const restante = fecha.getTime() - ahora.getTime()
          if (Number.isNaN(fecha.getTime()) || restante < 0 || restante > DIA) return []
          return [{ id: item.id, fecha, tele: item.tele, profesional: item.profesional, leido: leidos().has(item.id) }]
        })
        .sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
      setAvisos(nuevos)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo consultar la agenda.')
      setAvisos([])
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [session?.token])

  useEffect(() => {
    const controller = new AbortController()
    void cargar(controller.signal)
    const timer = window.setInterval(() => void cargar(controller.signal), 5 * 60 * 1000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [cargar])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [open])

  const noLeidos = avisos.filter(aviso => !readIds.has(aviso.id)).length
  const marcar = (ids: string[]) => {
    const actualizados = new Set([...readIds, ...ids])
    setReadIds(actualizados)
    sessionStorage.setItem(READ_KEY, JSON.stringify([...actualizados]))
    setAvisos(actuales => actuales.map(aviso => ({ ...aviso, leido: actualizados.has(aviso.id) })))
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-label={noLeidos ? `Notificaciones, ${noLeidos} sin leer` : 'Notificaciones'}
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-600 shadow-2xs transition-colors hover:border-blue-300 hover:bg-slate-100 hover:text-slate-900"
      >
        <Bell className="h-[18px] w-[18px]" />
        {noLeidos > 0 && (
          <span className="tabular-nums absolute -right-1 -top-1 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {noLeidos > 9 ? '9+' : noLeidos}
          </span>
        )}
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="Notificaciones de turnos"
          className="absolute right-0 top-12 z-50 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <header className="card-header flex items-center justify-between px-4 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-slate-950">Próximas 24 horas</h2>
              <p className="text-xs text-slate-500">Recordatorios activos de agenda</p>
            </div>
            <div className="flex items-center gap-1">
              {noLeidos > 0 && (
                <button
                  type="button"
                  onClick={() => marcar(avisos.map(aviso => aviso.id))}
                  aria-label="Marcar todas como leídas"
                  title="Marcar todas como leídas"
                  className="rounded-lg p-1.5 text-blue-700 transition-colors hover:bg-blue-50"
                >
                  <CheckCheck size={17} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar notificaciones"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
              >
                <X size={17} />
              </button>
            </div>
          </header>

          {loading && !avisos.length ? (
            <div className="flex items-center justify-center gap-2 p-6 text-sm text-slate-500">
              <LoaderCircle className="animate-spin text-blue-600" size={17} />
              <span>Consultando agenda…</span>
            </div>
          ) : error ? (
            <div role="status" className="p-4 text-sm text-amber-800">
              {error}
              <button
                type="button"
                onClick={() => void cargar()}
                className="ml-2 font-semibold text-blue-700 underline hover:text-blue-800"
              >
                Reintentar
              </button>
            </div>
          ) : avisos.length ? (
            <ul className="max-h-[min(60vh,28rem)] divide-y divide-slate-200 overflow-y-auto">
              {avisos.map(aviso => {
                const unread = !readIds.has(aviso.id)
                return (
                  <li key={aviso.id} className={`p-4 transition-colors ${unread ? 'bg-blue-50/70' : ''}`}>
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          aviso.tele ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {aviso.tele ? <Video size={17} /> : <CalendarClock size={17} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900">
                            {aviso.tele ? 'Teleconsulta' : 'Turno odontológico'}
                          </p>
                          {unread && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-hidden="true" />
                          )}
                        </div>
                        <p className="tabular-nums mt-1 text-xs font-medium text-slate-600">
                          {new Intl.DateTimeFormat('es-AR', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'short',
                          }).format(aviso.fecha)}{' '}
                          ·{' '}
                          {new Intl.DateTimeFormat('es-AR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(aviso.fecha)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">Profesional: {aviso.profesional}</p>
                        <div className="mt-3 flex items-center justify-between">
                          {(session?.role === 'ODONTOLOGO' || session?.role === 'RECEPCIONISTA') && (
                            <Link
                              to="/turnos"
                              onClick={() => setOpen(false)}
                              className="text-xs font-bold text-blue-700 transition-colors hover:underline"
                            >
                              Ver agenda →
                            </Link>
                          )}
                          {unread && (
                            <button
                              type="button"
                              onClick={() => marcar([aviso.id])}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100"
                            >
                              <Check size={13} />
                              Leída
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="px-6 py-8 text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                <CheckCheck size={20} />
              </span>
              <p className="mt-3 text-sm font-bold text-slate-900">Todo al día</p>
              <p className="mt-1 text-xs text-slate-500">No hay turnos programados en las próximas 24 horas.</p>
            </div>
          )}

          <footer className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-[11px] leading-4 text-slate-500">
            Los avisos se actualizan automáticamente mientras la aplicación permanece abierta.
          </footer>
        </section>
      )}
    </div>
  )
}

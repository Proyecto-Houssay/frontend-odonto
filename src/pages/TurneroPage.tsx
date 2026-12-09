import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BellRing,
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  MonitorPlay,
  RefreshCw,
  Stethoscope,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { apiRequest } from '../lib/api'

type TurnoSala = {
  id: number
  fecha: string
  hora: string
  motivo?: string
  estado: string
  paciente?: { id: number; nombre: string; apellido: string }
  odontologo?: { id: number; nombre: string; apellido: string; consultorio?: string }
}

type OdontologoSala = {
  id: number
  nombre: string
  apellido: string
  consultorio?: string | null
}

function localDateKey() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function playClinicalChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start)
      gain.gain.setValueAtTime(0.001, ctx.currentTime + start)
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + start + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + start)
      osc.stop(ctx.currentTime + start + duration)
    }
    playTone(587.33, 0, 0.35) // D5
    playTone(880.0, 0.22, 0.5) // A5
  } catch { /* audio bloqueado por navegador */ }
}

function speakAnnouncement(text: string) {
  try {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'es-AR'
    utter.rate = 0.95
    window.speechSynthesis.speak(utter)
  } catch { /* síntesis no disponible */ }
}

export const TurneroPage: React.FC = () => {
  const { session } = useAuth()
  const token = session?.token || ''

  const [turnos, setTurnos] = useState<TurnoSala[]>([])
  const [odontologos, setOdontologos] = useState<OdontologoSala[]>([])
  const [loading, setLoading] = useState(true)
  const [calledId, setCalledId] = useState<number | null>(null)
  const [calledAt, setCalledAt] = useState<string>('')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [tvMode, setTvMode] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [statusMessage, setStatusMessage] = useState('')

  const cargarSala = useCallback(async () => {
    if (!token) {
      setLoading(false)
      return
    }
    try {
      const [turnosData, docsData] = await Promise.all([
        apiRequest<TurnoSala[]>('/turnos', { token }).catch(() => []),
        apiRequest<OdontologoSala[]>('/odontologos', { token }).catch(() => []),
      ])
      setTurnos(Array.isArray(turnosData) ? turnosData : [])
      setOdontologos(Array.isArray(docsData) ? docsData : [])
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void cargarSala()
    const refresh = window.setInterval(() => void cargarSala(), 30_000)
    const clock = window.setInterval(() => setNow(new Date()), 1000)
    return () => {
      window.clearInterval(refresh)
      window.clearInterval(clock)
    }
  }, [cargarSala])

  const docMap = useMemo(() => {
    const m = new Map<number, OdontologoSala>()
    for (const d of odontologos) m.set(d.id, d)
    return m
  }, [odontologos])

  const today = localDateKey()
  const turnosHoy = useMemo(() => {
    const active = turnos.filter((t) => !/cancel|anulad/i.test(t.estado || ''))
    const ofToday = active.filter((t) => t.fecha === today)
    const pool = ofToday.length > 0 ? ofToday : active.filter((t) => t.fecha >= today)
    return pool.sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))
  }, [turnos, today])

  const enEspera = useMemo(
    () => turnosHoy.filter((t) => !/complet|atendid/i.test(t.estado || '')),
    [turnosHoy],
  )

  const turnoActual = useMemo(() => {
    if (calledId) {
      const found = turnosHoy.find((t) => t.id === calledId)
      if (found) return found
    }
    return enEspera[0] || null
  }, [calledId, turnosHoy, enEspera])

  const getConsultorio = (turno: TurnoSala) => {
    const doc = turno.odontologo?.id ? docMap.get(turno.odontologo.id) : undefined
    return doc?.consultorio || turno.odontologo?.consultorio || `Consultorio ${(turno.odontologo?.id || 1)}`
  }

  const getPacienteNombre = (turno: TurnoSala) =>
    turno.paciente ? `${turno.paciente.nombre} ${turno.paciente.apellido}` : `Paciente Turno #${turno.id}`

  const getProfesionalNombre = (turno: TurnoSala) =>
    turno.odontologo ? `Dr./Dra. ${turno.odontologo.nombre} ${turno.odontologo.apellido}` : 'Equipo Odontológico'

  const llamarPaciente = (turno: TurnoSala) => {
    setCalledId(turno.id)
    setCalledAt(new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(new Date()))
    const nombre = getPacienteNombre(turno)
    const consultorio = getConsultorio(turno)
    const profesional = getProfesionalNombre(turno)
    setStatusMessage(`Llamando a ${nombre} hacia ${consultorio} (${profesional}).`)
    if (soundEnabled) playClinicalChime()
    if (voiceEnabled) {
      speakAnnouncement(`Paciente ${nombre}, por favor pasar a ${consultorio} con ${profesional}.`)
    }
  }

  const marcarAtendido = async (turno: TurnoSala) => {
    try {
      await apiRequest(`/turnos/${turno.id}/estado`, {
        method: 'PUT',
        token,
        body: { estado: 'COMPLETADO' },
      })
      if (calledId === turno.id) setCalledId(null)
      setStatusMessage(`Turno de ${getPacienteNombre(turno)} marcado como COMPLETADO.`)
      await cargarSala()
    } catch {
      setStatusMessage('No se pudo actualizar el estado del turno.')
    }
  }

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
        setTvMode(true)
      } else {
        await document.exitFullscreen()
        setTvMode(false)
      }
    } catch {
      setTvMode((prev) => !prev)
    }
  }

  const reloj = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now)
  const fechaTexto = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)

  return (
    <div className="space-y-5">
      {/* Barra superior del Turnero */}
      <section className="dark-hero rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-100">
              <MonitorPlay className="h-3.5 w-3.5" /> NovaDent · Sala de Espera en Vivo
            </p>
            <h2 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">Turnero Digital de Consultorios</h2>
            <p className="mt-1 text-xs capitalize text-blue-200">{fechaTexto}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-right backdrop-blur-sm">
              <p className="font-mono text-2xl font-extrabold text-white tracking-wider">{reloj}</p>
              <p className="text-[10px] uppercase tracking-widest text-blue-200">Hora en vivo</p>
            </div>

            {!tvMode && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                  title="Timbre de llamado"
                >
                  {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-300" /> : <VolumeX className="h-4 w-4 text-slate-300" />}
                  Timbre
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceEnabled((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                  title="Anuncio por voz"
                >
                  <BellRing className={`h-4 w-4 ${voiceEnabled ? 'text-amber-300' : 'text-slate-400'}`} />
                  Voz
                </button>
                <button
                  type="button"
                  onClick={() => void cargarSala()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2.5 text-xs font-bold text-white shadow hover:bg-blue-500"
            >
              {tvMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              {tvMode ? 'Salir modo TV' : 'Modo TV'}
            </button>
          </div>
        </div>

        {/* Cartel gigante de llamado actual */}
        <div className="mt-6 rounded-3xl border border-blue-400/30 bg-white/10 p-6 sm:p-8 backdrop-blur-md">
          {turnoActual ? (
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-300/40 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  {calledId === turnoActual.id ? `Llamando ahora (${calledAt})` : 'Próximo en ingresar'}
                </span>
                <p className="mt-3 text-3xl font-black tracking-tight text-white sm:text-5xl">
                  {getPacienteNombre(turnoActual)}
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-3 text-base font-semibold text-blue-100 sm:text-xl">
                  <span className="inline-flex items-center gap-1.5">
                    <Stethoscope className="h-5 w-5 text-cyan-300" />
                    {getProfesionalNombre(turnoActual)}
                  </span>
                  <span className="text-blue-300">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-5 w-5 text-cyan-300" />
                    {turnoActual.hora?.slice(0, 5)} hs
                  </span>
                </p>
              </div>

              <div className="flex flex-col items-start lg:items-end gap-3">
                <div className="rounded-2xl bg-blue-600 px-6 py-4 text-center shadow-lg border border-blue-300/40">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-blue-100">Dirigirse a</p>
                  <p className="mt-0.5 text-2xl font-black text-white sm:text-3xl">{getConsultorio(turnoActual)}</p>
                </div>

                {!tvMode && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => llamarPaciente(turnoActual)}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow hover:bg-emerald-400"
                    >
                      <BellRing className="h-4 w-4" />
                      Anunciar llamado
                    </button>
                    <button
                      type="button"
                      onClick={() => void marcarAtendido(turnoActual)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Marcar atendido
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="py-8 text-center">
              <p className="text-xl font-bold text-white">No hay pacientes en sala de espera en este momento</p>
              <p className="mt-1 text-sm text-blue-200">Los turnos confirmados del día aparecerán aquí automáticamente.</p>
            </div>
          )}
        </div>
      </section>

      {statusMessage && !tvMode && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {statusMessage}
        </div>
      )}

      {/* Cola de próximos turnos en sala */}
      <section className="rounded-2xl border border-white/70 bg-white/92 p-5 shadow-md backdrop-blur-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            Próximos turnos en sala ({enEspera.length})
          </h3>
          <span className="text-xs text-slate-500">Actualización automática cada 30 segundos</span>
        </div>

        {enEspera.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
            Todos los turnos de hoy ya fueron atendidos.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {enEspera.map((turno) => {
              const isCurrent = turnoActual?.id === turno.id
              return (
                <article
                  key={turno.id}
                  className={`rounded-2xl border p-4 transition ${
                    isCurrent
                      ? 'border-blue-400 bg-blue-50/70 ring-2 ring-blue-200'
                      : 'border-slate-200 bg-white hover:border-blue-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-extrabold text-slate-900">{getPacienteNombre(turno)}</p>
                      <p className="text-xs font-semibold text-blue-700">
                        {getConsultorio(turno)} · {getProfesionalNombre(turno)}
                      </p>
                    </div>
                    <span className="rounded-xl bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                      {turno.hora?.slice(0, 5)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500 line-clamp-1">{turno.motivo || 'Consulta odontológica'}</p>

                  {!tvMode && (
                    <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => llamarPaciente(turno)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        Llamar
                      </button>
                      <button
                        type="button"
                        onClick={() => void marcarAtendido(turno)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Atendido
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

export default TurneroPage

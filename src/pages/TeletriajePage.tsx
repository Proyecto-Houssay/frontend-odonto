import React, { useState, useEffect, useMemo, useCallback, useContext } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import { AuthContext } from '../auth/context'
import {
  Video,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Calendar,
  User,
  Filter,
  CheckCircle2,
  XCircle,
  ExternalLink,
  PhoneCall,
  Search,
  Plus,
  Sparkles,
  Ban,
  X,
  RefreshCw,
  Copy,
  Check,
  Eye,
  Stethoscope,
  ClipboardList,
  SlidersHorizontal
} from 'lucide-react'

export interface Solicitud {
  id: number
  pacienteId: number
  pacienteNombre: string
  pacienteDni: string
  motivoConsulta: string
  descripcionSintomas?: string
  prioridadSugerida: string
  prioridadValidada?: string
  prioridadEfectiva: string
  estadoValidacion: string
  signosAlarma: boolean
  derivacionHumana: boolean
  origen: string
  estado: string
  profesionalValidadorId?: number
  profesionalValidadorNombre?: string
  observacionesClinicas?: string
  fechaCreacion: string
  fechaValidacion?: string
  turnoId?: number
}

export interface Cita {
  id: number
  solicitudId?: number
  turnoId: number
  pacienteId: number
  pacienteNombre: string
  pacienteDni: string
  odontologoId: number
  odontologoNombre: string
  fecha: string
  hora: string
  consentimientoInformado: boolean
  fechaConsentimiento?: string
  grabacionHabilitada: boolean
  estadoSala: string
  enlaceVideo?: string
  enlaceExpiraEn?: string
  enlaceFuncional: boolean
  expirada: boolean
  fechaCreacion: string
}

type AgendaTeleItem = {
  citaId?: number
  id?: number
  solicitudId?: number
  turnoId: number
  pacienteNombre?: string
  odontologoNombre?: string
  fecha: string
  hora: string
  estadoTurno?: string
  estadoSala?: string
  enlaceVideo?: string
  enlaceFuncional?: boolean
  expirada?: boolean
}

type PacienteOption = { id: number; nombre: string; apellido: string; dni?: string }
type OdontologoOption = { id: number; nombre: string; apellido: string; activo?: boolean; especialidad?: { nombre?: string } }
type RolTeletriaje = 'ADMINISTRADOR' | 'RECEPCIONISTA' | 'ODONTOLOGO' | 'PACIENTE'

const EJEMPLOS_RAPIDOS = [
  {
    label: 'Urgencia (Rojo)',
    badge: 'bg-red-100 text-red-800 border-red-200',
    motivo: 'Cara hinchada con fiebre y dolor intenso al masticar',
    sintomas: 'Comenzó hace 6 horas con inflamación facial del lado derecho, fiebre de 38.2°C y dificultad para abrir la boca.',
  },
  {
    label: 'Moderada (Amarillo)',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    motivo: 'Sensibilidad fuerte al frío y fractura de arreglo en molar',
    sintomas: 'Se desprendió una obturación ayer, molesta al tomar bebidas frías pero sin inflamación ni fiebre.',
  },
  {
    label: 'Rutina (Verde)',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    motivo: 'Control semestral y limpieza dental preventiva',
    sintomas: 'Sin dolor ni molestias actuales, solicita turno de higiene y control general.',
  },
]

function clasificarSintomasOrientativo(motivo: string, sintomas: string): { prioridad: 'ROJO' | 'AMARILLO' | 'VERDE'; alarma: boolean; razon: string } {
  const texto = `${motivo} ${sintomas}`.toLowerCase()
  if (/fiebre|hinchad|hinchaz[óo]n|edema|pus|absceso|infecci[óo]n|sangrad|hemorrag|golpe|trauma|avulsi[óo]n|trismo|no puedo abrir|dificultad para abrir|dificultad para tragar|dolor (severo|intenso|insoportable)/.test(texto)) {
    return {
      prioridad: 'ROJO',
      alarma: true,
      razon: 'Se detectaron posibles signos de alarma (inflamación, fiebre, trauma o dolor severo). Requiere revisión humana prioritaria.',
    }
  }
  if (/dolor|molest|sensibil|caries|fractura|roto|enc[íi]a|inflam|muela|calor|fr[íi]o/.test(texto)) {
    return {
      prioridad: 'AMARILLO',
      alarma: false,
      razon: 'Molestia moderada o síntoma localizado. Sugiere atención prioritaria programada.',
    }
  }
  return {
    prioridad: 'VERDE',
    alarma: false,
    razon: 'Consulta preventiva, control o rutina sin signos de alarma declarados.',
  }
}

function dateIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatFechaCorta(iso?: string): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace('T', ' ')
    return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d)
  } catch {
    return iso.slice(0, 16)
  }
}

function SafeLink({ to, className, children }: { to: string; className: string; children: React.ReactNode }) {
  const inRouter = useInRouterContext()
  if (inRouter) {
    return <Link to={to} className={className}>{children}</Link>
  }
  return <a href={to} className={className}>{children}</a>
}

export const TeletriajePage: React.FC = () => {
  const authContext = useContext(AuthContext)
  const session = authContext?.session
  const logout = authContext?.logout

  const [token, setToken] = useState<string>(() => {
    if (session?.token) return session.token.replace(/^Bearer\s+/i, '')
    try {
      const saved = JSON.parse(sessionStorage.getItem('novadent.auth.session') || '{}') as { token?: string }
      return saved.token ? saved.token.replace(/^Bearer\s+/i, '') : ''
    } catch {
      return ''
    }
  })

  const [rol, setRol] = useState<RolTeletriaje>(() => {
    const activeRole = session?.role
    if (activeRole === 'ADMINISTRADOR') return 'ADMINISTRADOR'
    if (activeRole === 'PACIENTE') return 'PACIENTE'
    if (activeRole === 'ODONTOLOGO') return 'ODONTOLOGO'
    if (activeRole === 'RECEPCIONISTA') return 'RECEPCIONISTA'
    try {
      const saved = JSON.parse(sessionStorage.getItem('novadent.auth.session') || '{}') as { role?: string }
      if (saved.role === 'ADMINISTRADOR') return 'ADMINISTRADOR'
      if (saved.role === 'PACIENTE') return 'PACIENTE'
      if (saved.role === 'ODONTOLOGO') return 'ODONTOLOGO'
      return 'RECEPCIONISTA'
    } catch {
      return 'RECEPCIONISTA'
    }
  })
  const [pacienteIdActivo, setPacienteIdActivo] = useState<string>('1')
  const [showJwtConfig, setShowJwtConfig] = useState<boolean>(false)

  useEffect(() => {
    if (session?.token) {
      setToken(session.token.replace(/^Bearer\s+/i, ''))
    }
    if (session?.role) {
      if (session.role === 'ADMINISTRADOR') setRol('ADMINISTRADOR')
      else if (session.role === 'PACIENTE') setRol('PACIENTE')
      else if (session.role === 'ODONTOLOGO') setRol('ODONTOLOGO')
      else setRol('RECEPCIONISTA')
    }
  }, [session])

  const canValidate = rol === 'ODONTOLOGO' || rol === 'ADMINISTRADOR'

  // Datos
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
  const [citas, setCitas] = useState<Cita[]>([])
  const [agendaCitas, setAgendaCitas] = useState<AgendaTeleItem[]>([])
  const [pacientesList, setPacientesList] = useState<PacienteOption[]>([])
  const [odontologosList, setOdontologosList] = useState<OdontologoOption[]>([])
  const [horariosLibres, setHorariosLibres] = useState<string[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [errorStatus, setErrorStatus] = useState<number | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null)

  // Filtros
  const [filtroPrioridad, setFiltroPrioridad] = useState<string>('TODAS')
  const [filtroValidacion, setFiltroValidacion] = useState<string>('TODAS')
  const [busqueda, setBusqueda] = useState<string>('')

  // Modales
  const [solicitudDetalle, setSolicitudDetalle] = useState<Solicitud | null>(null)
  const [showNuevaModal, setShowNuevaModal] = useState(false)
  const [nuevaPacienteId, setNuevaPacienteId] = useState('')
  const [nuevoMotivo, setNuevoMotivo] = useState('')
  const [nuevosSintomas, setNuevosSintomas] = useState('')
  const [creatingSolicitud, setCreatingSolicitud] = useState(false)

  const [solicitudParaValidar, setSolicitudParaValidar] = useState<Solicitud | null>(null)
  const [nuevaPrioridad, setNuevaPrioridad] = useState<string>('AMARILLO')
  const [observacionesValidacion, setObservacionesValidacion] = useState<string>('')

  const [solicitudParaReservar, setSolicitudParaReservar] = useState<Solicitud | null>(null)
  const [odontologoIdReserva, setOdontologoIdReserva] = useState<string>('1')
  const [fechaReserva, setFechaReserva] = useState<string>('')
  const [horaReserva, setHoraReserva] = useState<string>('10:00')
  const [motivoReserva, setMotivoReserva] = useState<string>('')
  const [consentimiento, setConsentimiento] = useState<boolean>(false)
  const [requiereVideo, setRequiereVideo] = useState<boolean>(true)
  const [reservaConflictError, setReservaConflictError] = useState<string | null>(null)
  const [reservaConfirmada, setReservaConfirmada] = useState<Cita | null>(null)

  const getHeaders = useCallback((): Record<string, string> => {
    let activeToken = token.trim()
    if (!activeToken) {
      try {
        const saved = JSON.parse(sessionStorage.getItem('novadent.auth.session') || '{}') as { token?: string }
        if (saved.token) activeToken = saved.token.replace(/^Bearer\s+/i, '')
      } catch { /* ignorar */ }
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (activeToken) headers.Authorization = `Bearer ${activeToken}`
    return headers
  }, [token])

  const cargarDatos = useCallback(async () => {
    setLoading(true)
    setErrorStatus(null)
    setErrorMessage(null)
    const headers = getHeaders()

    try {
      if (rol === 'PACIENTE') {
        const idPac = pacienteIdActivo.trim() || '1'
        const resSol = await fetch(`/api/teletriaje/solicitudes/paciente/${idPac}`, { headers })
        if (resSol.status === 401 || resSol.status === 403) {
          setErrorStatus(resSol.status)
          setErrorMessage(
            resSol.status === 401
              ? 'Sesión vencida o token no válido. Inicie sesión nuevamente.'
              : 'Acceso denegado (403): Solo puede consultar sus propias solicitudes.'
          )
          setSolicitudes([])
          setCitas([])
          setLoading(false)
          return
        }
        if (resSol.ok) {
          const dataSol = await resSol.json()
          setSolicitudes(Array.isArray(dataSol) ? dataSol : [])
        }

        const resCitas = await fetch(`/api/teletriaje/citas/paciente/${idPac}`, { headers })
        if (resCitas.ok) {
          const dataCitas = await resCitas.json()
          setCitas(Array.isArray(dataCitas) ? dataCitas : [])
        }
      } else {
        const resSol = await fetch('/api/teletriaje/solicitudes', { headers })
        if (resSol.status === 401) {
          setErrorStatus(401)
          setErrorMessage('Sesión vencida o token no válido. Inicie sesión nuevamente.')
          setSolicitudes([])
          setLoading(false)
          return
        }
        if (resSol.status === 403) {
          setErrorStatus(403)
          setErrorMessage('Acceso denegado (403): Solo personal autorizado puede consultar la cola completa.')
          setSolicitudes([])
          setLoading(false)
          return
        }
        if (resSol.ok) {
          const dataSol = await resSol.json()
          setSolicitudes(Array.isArray(dataSol) ? dataSol : [])
        }

        const hoy = new Date()
        const desde = new Date(hoy.getTime() - 7 * 86400000)
        const hasta = new Date(hoy.getTime() + 60 * 86400000)
        const [resPac, resDocs, resAgenda] = await Promise.allSettled([
          fetch('/api/pacientes', { headers }),
          fetch('/api/odontologos', { headers }),
          fetch(`/api/teletriaje/citas/agenda?desde=${dateIso(desde)}&hasta=${dateIso(hasta)}`, { headers }),
        ])
        if (resPac.status === 'fulfilled' && resPac.value.ok) {
          const pacs = await resPac.value.json().catch(() => [])
          if (Array.isArray(pacs) && pacs.every((p) => p && 'nombre' in p && 'apellido' in p)) {
            setPacientesList(pacs)
          }
        }
        if (resDocs.status === 'fulfilled' && resDocs.value.ok) {
          const docs = await resDocs.value.json().catch(() => [])
          if (Array.isArray(docs) && docs.every((d) => d && 'nombre' in d && 'apellido' in d && 'matricula' in d)) {
            setOdontologosList(docs.filter((d) => d.activo !== false))
          }
        }
        if (resAgenda.status === 'fulfilled' && resAgenda.value.ok) {
          const agenda = await resAgenda.value.json().catch(() => [])
          if (Array.isArray(agenda)) setAgendaCitas(agenda)
        }
      }
    } catch (err: unknown) {
      setErrorStatus(500)
      setErrorMessage(err instanceof Error ? err.message : 'Error al conectar con la API de teletriaje')
    } finally {
      setLoading(false)
    }
  }, [getHeaders, rol, pacienteIdActivo])

  useEffect(() => {
    void cargarDatos()
  }, [cargarDatos])

  useEffect(() => {
    if (!solicitudParaReservar || !odontologoIdReserva || !fechaReserva) {
      setHorariosLibres([])
      return
    }
    let alive = true
    const headers = getHeaders()
    fetch(`/api/turnos/disponibilidad/fecha/${fechaReserva}?odontologoId=${encodeURIComponent(odontologoIdReserva)}`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { horariosDisponibles?: string[] } | null) => {
        if (!alive) return
        if (data && Array.isArray(data.horariosDisponibles) && data.horariosDisponibles.length > 0) {
          const formatted = data.horariosDisponibles.map((h) => h.slice(0, 5))
          setHorariosLibres(formatted)
          setHoraReserva((prev) => (formatted.includes(prev) ? prev : formatted[0]))
        } else {
          setHorariosLibres([])
        }
      })
      .catch(() => { if (alive) setHorariosLibres([]) })
    return () => { alive = false }
  }, [solicitudParaReservar, odontologoIdReserva, fechaReserva, getHeaders])

  const citaPorTurno = useMemo(() => {
    const map = new Map<number, AgendaTeleItem>()
    for (const item of agendaCitas) {
      if (item.turnoId) map.set(item.turnoId, item)
    }
    return map
  }, [agendaCitas])

  const salasActivas = useMemo(
    () => agendaCitas.filter((c) => c.enlaceFuncional && c.enlaceVideo && !c.expirada),
    [agendaCitas],
  )

  const kpis = useMemo(() => {
    let rojos = 0
    let amarillos = 0
    let verdes = 0
    let sinValidar = 0
    for (const s of solicitudes) {
      const p = (s.prioridadEfectiva || '').toUpperCase()
      if (p === 'ROJO' || p === 'ALTA' || p === 'URGENTE') rojos++
      else if (p === 'AMARILLO' || p === 'MEDIA') amarillos++
      else verdes++
      if (s.estadoValidacion !== 'VALIDADA') sinValidar++
    }
    return { rojos, amarillos, verdes, sinValidar, salas: salasActivas.length }
  }, [solicitudes, salasActivas])

  const previewTriaje = useMemo(
    () => clasificarSintomasOrientativo(nuevoMotivo, nuevosSintomas),
    [nuevoMotivo, nuevosSintomas],
  )

  const solicitudesFiltradas = useMemo(() => {
    return solicitudes.filter((s) => {
      const prioridadMatch =
        filtroPrioridad === 'TODAS' ||
        s.prioridadEfectiva?.toUpperCase() === filtroPrioridad.toUpperCase()

      const validacionMatch =
        filtroValidacion === 'TODAS' ||
        (filtroValidacion === 'SUGERIDA' && s.estadoValidacion === 'SUGERIDA') ||
        (filtroValidacion === 'VALIDADA' && s.estadoValidacion === 'VALIDADA') ||
        (filtroValidacion === 'ALARMA' && (s.signosAlarma || s.derivacionHumana))

      const busquedaLower = busqueda.toLowerCase().trim()
      const searchMatch =
        !busquedaLower ||
        (s.pacienteNombre && s.pacienteNombre.toLowerCase().includes(busquedaLower)) ||
        (s.pacienteDni && s.pacienteDni.includes(busquedaLower)) ||
        (s.motivoConsulta && s.motivoConsulta.toLowerCase().includes(busquedaLower)) ||
        (s.descripcionSintomas && s.descripcionSintomas.toLowerCase().includes(busquedaLower))

      return prioridadMatch && validacionMatch && searchMatch
    })
  }, [solicitudes, filtroPrioridad, filtroValidacion, busqueda])

  const copyVideoLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedUrl(url)
      window.setTimeout(() => setCopiedUrl((curr) => (curr === url ? null : curr)), 2000)
    } catch { /* clipboard no disponible */ }
  }

  const handleCrearSolicitud = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nuevoMotivo.trim()) return
    const pid = Number(nuevaPacienteId || pacientesList[0]?.id || 1)
    setCreatingSolicitud(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const res = await fetch('/api/teletriaje/solicitudes', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          pacienteId: pid,
          motivoConsulta: nuevoMotivo.trim(),
          descripcionSintomas: nuevosSintomas.trim() || undefined,
          prioridadSugerida: previewTriaje.prioridad,
          signosAlarma: previewTriaje.alarma,
          origen: 'WEB',
        }),
      })
      if (!res.ok) {
        const txt = await res.text()
        setErrorMessage(txt || 'No se pudo registrar la consulta de teletriaje.')
        return
      }
      const creada: Solicitud = await res.json()
      setSuccessMessage(
        `Consulta de teletriaje #${creada.id} ingresada con prioridad sugerida ${creada.prioridadEfectiva} (pendiente de validación profesional).`,
      )
      setShowNuevaModal(false)
      setNuevoMotivo('')
      setNuevosSintomas('')
      await cargarDatos()
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : 'Error al enviar la solicitud de teletriaje.')
    } finally {
      setCreatingSolicitud(false)
    }
  }

  const handleRevocarEnlace = async (citaId: number) => {
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await fetch(`/api/teletriaje/citas/${citaId}/revocar`, {
        method: 'POST',
        headers: getHeaders(),
      })
      if (!res.ok) {
        const txt = await res.text()
        setErrorMessage(txt || 'No se pudo revocar el enlace de videoconsulta.')
        return
      }
      setSuccessMessage(`Enlace de videoconsulta (cita #${citaId}) revocado correctamente.`)
      await cargarDatos()
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : 'Error al revocar el enlace.')
    }
  }

  const handleValidarPrioridad = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!solicitudParaValidar) return

    setLoading(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const res = await fetch(`/api/teletriaje/solicitudes/${solicitudParaValidar.id}/prioridad`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({
          nuevaPrioridad,
          observacionesClinicas: observacionesValidacion
        })
      })

      if (res.status === 403) {
        setErrorMessage('Acceso denegado (403): Solo un profesional Odontólogo o Administrador puede validar la prioridad.')
        setLoading(false)
        return
      }

      if (!res.ok) {
        const errorText = await res.text()
        setErrorMessage(errorText || 'Error al validar la prioridad.')
        setLoading(false)
        return
      }

      setSuccessMessage(`Prioridad de la solicitud #${solicitudParaValidar.id} validada correctamente como ${nuevaPrioridad}.`)
      setSolicitudParaValidar(null)
      setObservacionesValidacion('')
      await cargarDatos()
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error al procesar la validación.')
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmarReserva = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!solicitudParaReservar) return

    setReservaConflictError(null)
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!consentimiento) {
      setReservaConflictError('Debe aceptar el consentimiento informado para confirmar la reserva de teletriaje.')
      return
    }

    if (!fechaReserva) {
      setReservaConflictError('Debe seleccionar una fecha válida.')
      return
    }

    setLoading(true)
    try {
      const res = await fetch(`/api/teletriaje/solicitudes/${solicitudParaReservar.id}/reservar`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          odontologoId: Number(odontologoIdReserva),
          fecha: fechaReserva,
          hora: horaReserva.length === 5 ? `${horaReserva}:00` : horaReserva,
          motivo: motivoReserva || `Teletriaje: ${solicitudParaReservar.motivoConsulta}`,
          consentimientoInformado: consentimiento,
          requiereVideollamada: requiereVideo
        })
      })

      if (res.status === 409) {
        const txt = await res.text()
        setReservaConflictError(
          `Conflicto de horario (409): ${txt || 'El profesional ya no cuenta con disponibilidad en el horario seleccionado o la solicitud ya cuenta con reserva.'}`
        )
        setLoading(false)
        return
      }

      if (res.status === 401) {
        setReservaConflictError('Sesión vencida: Debe autenticarse nuevamente.')
        setLoading(false)
        return
      }

      if (res.status === 403) {
        setReservaConflictError('Acceso denegado (403): No tiene permisos para registrar reservas.')
        setLoading(false)
        return
      }

      if (!res.ok) {
        const errTxt = await res.text()
        setReservaConflictError(errTxt || 'No se pudo confirmar la reserva.')
        setLoading(false)
        return
      }

      const citaCreada: Cita = await res.json()
      setReservaConfirmada(citaCreada)
      setSuccessMessage(`Reserva confirmada con éxito. Turno #${citaCreada.turnoId} asignado.`)
      setSolicitudParaReservar(null)
      setConsentimiento(false)
      await cargarDatos()
    } catch (err: unknown) {
      setReservaConflictError(err instanceof Error ? err.message : 'Error al comunicar con el servidor.')
    } finally {
      setLoading(false)
    }
  }

  const badgePrioridad = (prioridad: string, validada: boolean, signosAlarma: boolean) => {
    const p = prioridad?.toUpperCase() || 'VERDE'

    let colorClase = 'bg-emerald-100 text-emerald-800 border-emerald-300'
    let texto = 'Verde (Baja)'

    if (p === 'ROJO' || p === 'ALTA' || p === 'URGENTE') {
      colorClase = 'bg-red-100 text-red-800 border-red-300'
      texto = 'Rojo (Urgente / Alta)'
    } else if (p === 'AMARILLO' || p === 'MEDIA') {
      colorClase = 'bg-amber-100 text-amber-800 border-amber-300'
      texto = 'Amarillo (Media / Prioritaria)'
    }

    return (
      <div className="flex flex-col gap-1 items-start">
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${colorClase}`}>
          <span className="w-2 h-2 rounded-full bg-current"></span>
          {texto}
        </span>
        <span className="text-[11px] text-slate-500 font-medium">
          {validada ? (
            <span className="text-blue-700 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 inline" /> Validada por profesional
            </span>
          ) : (
            <span className="text-slate-500">Prioridad sugerida (orientativa)</span>
          )}
        </span>
        {signosAlarma && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-bold">
            <AlertTriangle className="w-3 h-3" /> Atención humana inmediata
          </span>
        )}
      </div>
    )
  }

  const rowAccent = (prioridad: string) => {
    const p = (prioridad || '').toUpperCase()
    if (p === 'ROJO' || p === 'ALTA' || p === 'URGENTE') return 'border-l-4 border-l-red-500 bg-red-50/25 hover:bg-red-50/45'
    if (p === 'AMARILLO' || p === 'MEDIA') return 'border-l-4 border-l-amber-400 hover:bg-amber-50/30'
    return 'border-l-4 border-l-emerald-500 hover:bg-slate-50/80'
  }

  const horarioOptions = horariosLibres.length > 0 ? horariosLibres : ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00']

  return (
    <div className="space-y-5">
      {/* Encabezado Ejecutivo */}
      <section className="rounded-2xl border border-white/70 bg-white/88 px-5 py-4 shadow-md shadow-blue-950/5 backdrop-blur-xl sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-blue-700">
              NovaDent · Telemedicina &amp; Semáforo Clínico
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 flex items-center gap-2 sm:text-3xl">
              <Video className="w-7 h-7 text-blue-600" />
              Gestión de Teletriaje y Cola Prioritaria
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Clasificación orientativa por semáforo clínico con validación profesional obligatoria y videoconsulta segura.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void cargarDatos()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Recargar
            </button>
            {rol !== 'PACIENTE' && (
              <button
                type="button"
                onClick={() => {
                  setNuevaPacienteId(pacientesList[0] ? String(pacientesList[0].id) : '1')
                  setShowNuevaModal(true)
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Nueva consulta de teletriaje
              </button>
            )}
          </div>
        </div>

        {/* Barra compacta de vista por rol + toggle opcional de JWT */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <User className="h-3.5 w-3.5 text-blue-600" />
              Vista:
            </span>
            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
              {(['ADMINISTRADOR', 'ODONTOLOGO', 'RECEPCIONISTA', 'PACIENTE'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRol(r)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    rol === r ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {r === 'ADMINISTRADOR'
                    ? 'Administrador'
                    : r === 'ODONTOLOGO'
                    ? 'Odontólogo'
                    : r === 'RECEPCIONISTA'
                    ? 'Recepcionista'
                    : 'Paciente'}
                </button>
              ))}
            </div>

            {rol === 'PACIENTE' && (
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                <label htmlFor="pacienteIdInput" className="text-[11px] font-semibold text-slate-600">
                  ID Paciente:
                </label>
                <input
                  id="pacienteIdInput"
                  type="text"
                  value={pacienteIdActivo}
                  onChange={(e) => setPacienteIdActivo(e.target.value)}
                  className="w-12 rounded border border-slate-200 px-1.5 py-0.5 text-xs text-slate-800"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowJwtConfig((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showJwtConfig ? 'Ocultar token JWT' : 'Token JWT'}
          </button>
        </div>

        {showJwtConfig && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <label htmlFor="tokenBearerInput" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              Token JWT:
            </label>
            <input
              id="tokenBearerInput"
              type="password"
              placeholder="Bearer token sincronizado automáticamente con tu sesión"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="flex-1 min-w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
            />
          </div>
        )}
      </section>

      {/* Tarjetas KPI Interactivas (solo vista clínica/staff) */}
      {rol !== 'PACIENTE' && (
        <section aria-label="Resumen del semáforo clínico" className="grid gap-3 grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            onClick={() => {
              setFiltroPrioridad((curr) => (curr === 'ROJO' ? 'TODAS' : 'ROJO'))
              setFiltroValidacion('TODAS')
            }}
            className={`text-left rounded-2xl border p-4 shadow-sm backdrop-blur-xl transition ${
              filtroPrioridad === 'ROJO'
                ? 'border-red-500 bg-red-50 ring-2 ring-red-200'
                : 'border-white/70 bg-white/90 hover:border-red-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-red-700">Urgencias ROJO</span>
              <span className={`h-2.5 w-2.5 rounded-full bg-red-600 ${kpis.rojos > 0 ? 'animate-pulse' : ''}`} />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{kpis.rojos}</p>
            <p className="text-[11px] text-slate-500">Clic para filtrar</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFiltroPrioridad((curr) => (curr === 'AMARILLO' ? 'TODAS' : 'AMARILLO'))
              setFiltroValidacion('TODAS')
            }}
            className={`text-left rounded-2xl border p-4 shadow-sm backdrop-blur-xl transition ${
              filtroPrioridad === 'AMARILLO'
                ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-200'
                : 'border-white/70 bg-white/90 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-700">Moderada AMARILLO</span>
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{kpis.amarillos}</p>
            <p className="text-[11px] text-slate-500">Turno prioritario</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFiltroPrioridad((curr) => (curr === 'VERDE' ? 'TODAS' : 'VERDE'))
              setFiltroValidacion('TODAS')
            }}
            className={`text-left rounded-2xl border p-4 shadow-sm backdrop-blur-xl transition ${
              filtroPrioridad === 'VERDE'
                ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                : 'border-white/70 bg-white/90 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-700">Rutina VERDE</span>
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{kpis.verdes}</p>
            <p className="text-[11px] text-slate-500">Control general</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFiltroValidacion((curr) => (curr === 'SUGERIDA' ? 'TODAS' : 'SUGERIDA'))
              setFiltroPrioridad('TODAS')
            }}
            className={`text-left rounded-2xl border p-4 shadow-sm backdrop-blur-xl transition ${
              filtroValidacion === 'SUGERIDA'
                ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200'
                : 'border-white/70 bg-white/90 hover:border-blue-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-700">Sin validar</span>
              <ShieldCheck className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{kpis.sinValidar}</p>
            <p className="text-[11px] text-slate-500">Requieren revisión médica</p>
          </button>

          <div className="col-span-2 lg:col-span-1 rounded-2xl border border-white/70 bg-white/90 p-4 shadow-sm backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-violet-700">Salas activas</span>
              <Video className="h-4 w-4 text-violet-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{kpis.salas}</p>
            <p className="text-[11px] text-slate-500">Videoconsultas listas</p>
          </div>
        </section>
      )}

      {/* Notificaciones globales */}
      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-xl flex items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button type="button" onClick={() => setSuccessMessage(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl flex items-center justify-between gap-3 text-sm flex-wrap">
          <div className="flex items-center gap-3">
            <XCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {errorStatus === 401 && (
            <button
              type="button"
              onClick={() => {
                if (logout) logout()
                sessionStorage.removeItem('novadent.auth.session')
                window.location.href = '/'
              }}
              className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg text-xs transition-colors shrink-0"
            >
              Iniciar sesión nuevamente
            </button>
          )}
        </div>
      )}

      {/* VISTA PARA PACIENTE */}
      {rol === 'PACIENTE' ? (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-600" />
              Mis Citas de Teletriaje
            </h3>

            {loading ? (
              <p className="text-sm text-slate-500 py-4">Cargando citas de teletriaje...</p>
            ) : citas.length === 0 ? (
              <div className="text-center py-8 text-slate-500 space-y-2">
                <Video className="w-10 h-10 mx-auto text-slate-300" />
                <p className="font-medium">No tiene citas de teletriaje programadas.</p>
                <p className="text-xs text-slate-400">Cuando el equipo reserve una cita, aparecerá aquí con los detalles y el enlace seguro.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {citas.map((cita) => (
                  <div key={cita.id} className="border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800">Cita #{cita.id}</span>
                        <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono">
                          {cita.fecha} {cita.hora}
                        </span>
                        <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          Turno #{cita.turnoId}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">Profesional: {cita.odontologoNombre || 'Asignado'}</p>
                      <p className="text-xs text-slate-500">
                        Consentimiento informado: {cita.consentimientoInformado ? 'Registrado ✓' : 'Pendiente'}
                      </p>
                      {cita.expirada && (
                        <p className="text-xs text-red-600 font-semibold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Enlace de teletriaje expirado / caducado
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {cita.enlaceFuncional && cita.enlaceVideo ? (
                        <a
                          href={cita.enlaceVideo}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs px-4 py-2 rounded-xl transition-colors shadow-xs"
                        >
                          <PhoneCall className="w-4 h-4" />
                          Ingresar a Videollamada
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <div className="text-right">
                          <span className="inline-block text-xs bg-slate-100 text-slate-600 px-3 py-1.5 rounded-lg border border-slate-200">
                            {cita.expirada ? 'Enlace caducado' : 'Pendiente de generación de sala'}
                          </span>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Sin proveedor configurado o fuera de P0
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* VISTA PARA ADMINISTRADOR, RECEPCIONISTA Y ODONTÓLOGO */
        <div className="space-y-5">
          {/* Barra de Filtros */}
          <div className="bg-white/95 rounded-2xl border border-white/70 p-4 shadow-sm backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold">
                <Filter className="w-4 h-4" />
                <span>Filtros:</span>
              </div>

              <select
                aria-label="Filtrar por prioridad"
                value={filtroPrioridad}
                onChange={(e) => setFiltroPrioridad(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-700 focus:outline-hidden focus:border-blue-500"
              >
                <option value="TODAS">Prioridad: Todas</option>
                <option value="ROJO">Rojo (Urgente / Alta)</option>
                <option value="AMARILLO">Amarillo (Media)</option>
                <option value="VERDE">Verde (Baja)</option>
              </select>

              <select
                aria-label="Filtrar por validación"
                value={filtroValidacion}
                onChange={(e) => setFiltroValidacion(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-700 focus:outline-hidden focus:border-blue-500"
              >
                <option value="TODAS">Estado: Todos</option>
                <option value="SUGERIDA">Solo Sugeridas (Orientativas)</option>
                <option value="VALIDADA">Solo Validadas por Profesional</option>
                <option value="ALARMA">Con Signos de Alarma</option>
              </select>

              {(filtroPrioridad !== 'TODAS' || filtroValidacion !== 'TODAS' || busqueda) && (
                <button
                  type="button"
                  onClick={() => {
                    setFiltroPrioridad('TODAS')
                    setFiltroValidacion('TODAS')
                    setBusqueda('')
                  }}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Limpiar filtros
                </button>
              )}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar paciente, DNI o síntomas..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-700 focus:outline-hidden focus:border-blue-500"
              />
            </div>
          </div>

          {/* Tabla de la Cola de Prioridad */}
          <div className="bg-white/95 rounded-2xl border border-white/70 overflow-hidden shadow-md backdrop-blur-xl">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <Clock className="w-5 h-5 text-blue-600" />
                Cola de Prioridad Clínica ({solicitudesFiltradas.length})
              </h3>
              <span className="text-xs text-slate-500">Ordenada automáticamente por prioridad clínica y orden de ingreso</span>
            </div>

            {errorStatus === 403 ? (
              <div className="p-8 text-center text-red-700 space-y-2">
                <XCircle className="w-10 h-10 text-red-500 mx-auto" />
                <p className="font-bold">Acceso Denegado (403)</p>
                <p className="text-xs">Solo el personal autorizado puede ver la cola completa de solicitudes.</p>
              </div>
            ) : loading ? (
              <div className="p-8 text-center text-slate-500">Cargando cola de teletriaje...</div>
            ) : solicitudesFiltradas.length === 0 ? (
              <div className="p-12 text-center text-slate-500 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="font-medium text-slate-600">No hay solicitudes pendientes en la cola.</p>
                <p className="text-xs text-slate-400">Las nuevas solicitudes registradas por web o recepción se mostrarán aquí priorizadas.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold text-[11px]">
                    <tr>
                      <th className="px-4 py-3">Paciente / Ingreso</th>
                      <th className="px-4 py-3">Motivo y Síntomas</th>
                      <th className="px-4 py-3">Semáforo y Validación</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {solicitudesFiltradas.map((sol) => {
                      const citaAsociada = sol.turnoId ? citaPorTurno.get(sol.turnoId) : undefined
                      const citaId = citaAsociada?.citaId || citaAsociada?.id
                      return (
                        <tr key={sol.id} className={`transition-colors ${rowAccent(sol.prioridadEfectiva)}`}>
                          <td className="px-4 py-3.5 align-top">
                            <p className="font-bold text-slate-900">{sol.pacienteNombre || `Paciente #${sol.pacienteId}`}</p>
                            <p className="text-slate-500 text-[11px]">DNI: {sol.pacienteDni || '-'}</p>
                            <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                              <span className="font-mono">#{sol.id}</span>
                              {sol.fechaCreacion && <span>· {formatFechaCorta(sol.fechaCreacion)}</span>}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 max-w-sm align-top">
                            <p className="font-semibold text-slate-800">{sol.motivoConsulta}</p>
                            {sol.descripcionSintomas && (
                              <p className="text-slate-600 text-[11px] line-clamp-2 mt-0.5">
                                {sol.descripcionSintomas}
                              </p>
                            )}
                            {sol.observacionesClinicas && (
                              <p className="text-blue-800 bg-blue-50 border border-blue-100 px-2 py-1 rounded-lg text-[10px] mt-1.5">
                                <strong>Obs. profesional:</strong> {sol.observacionesClinicas}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            {badgePrioridad(
                              sol.prioridadEfectiva,
                              sol.estadoValidacion === 'VALIDADA',
                              sol.signosAlarma || sol.derivacionHumana
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                sol.estado === 'RESERVADA'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : sol.estado === 'DERIVADA_URGENTE'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {sol.estado}
                            </span>
                            {sol.turnoId && (
                              <p className="text-[11px] font-semibold text-emerald-700 mt-1">Turno #{sol.turnoId}</p>
                            )}
                            {sol.profesionalValidadorNombre && (
                              <p className="text-[10px] text-slate-400 mt-0.5">Val.: {sol.profesionalValidadorNombre}</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right align-top">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSolicitudDetalle(sol)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold"
                                title="Ver detalle clínico completo"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Detalle
                              </button>

                              {canValidate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSolicitudParaValidar(sol)
                                    setNuevaPrioridad(sol.prioridadEfectiva || 'AMARILLO')
                                    setObservacionesValidacion(sol.observacionesClinicas || '')
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold transition-colors"
                                >
                                  Validar
                                </button>
                              )}

                              {sol.estado !== 'RESERVADA' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSolicitudParaReservar(sol)
                                    if (odontologosList.length > 0 && !odontologosList.some((d) => String(d.id) === odontologoIdReserva)) {
                                      setOdontologoIdReserva(String(odontologosList[0].id))
                                    }
                                    setFechaReserva(new Date().toISOString().split('T')[0])
                                    setReservaConflictError(null)
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold transition-colors shadow-xs"
                                >
                                  Reservar
                                </button>
                              )}

                              {citaAsociada?.enlaceFuncional && citaAsociada.enlaceVideo && (
                                <a
                                  href={citaAsociada.enlaceVideo}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 text-white hover:bg-violet-700 text-xs font-semibold"
                                >
                                  <PhoneCall className="w-3.5 h-3.5" />
                                  Sala
                                </a>
                              )}

                              {canValidate && citaId && citaAsociada?.enlaceFuncional && (
                                <button
                                  type="button"
                                  onClick={() => void handleRevocarEnlace(citaId)}
                                  title="Revocar enlace de videollamada"
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  Revocar
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Tira de Salas de Videoconsulta Activas */}
          {salasActivas.length > 0 && (
            <section className="rounded-2xl border border-violet-200 bg-white/95 p-5 shadow-sm backdrop-blur-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Video className="h-4 w-4 text-violet-600" />
                  Salas de Videoconsulta Habilitadas ({salasActivas.length})
                </h3>
                <span className="text-[11px] font-medium text-violet-700">Enlaces seguros vigentes</span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {salasActivas.map((cita) => {
                  const idSala = cita.citaId || cita.id || cita.turnoId
                  return (
                    <div
                      key={idSala}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-100 bg-violet-50/40 p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {cita.pacienteNombre || `Turno #${cita.turnoId}`}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {cita.fecha} · {cita.hora?.slice(0, 5)} · {cita.odontologoNombre || 'Equipo clínico'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {cita.enlaceVideo && (
                          <>
                            <button
                              type="button"
                              onClick={() => void copyVideoLink(cita.enlaceVideo!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {copiedUrl === cita.enlaceVideo ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                              {copiedUrl === cita.enlaceVideo ? 'Copiado' : 'Copiar'}
                            </button>
                            <a
                              href={cita.enlaceVideo}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-violet-700"
                            >
                              <PhoneCall className="h-3.5 w-3.5" />
                              Entrar
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Modal: Detalle Clínico Completo del Caso */}
      {solicitudDetalle && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                  Caso de Teletriaje #{solicitudDetalle.id}
                </p>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {solicitudDetalle.pacienteNombre || `Paciente #${solicitudDetalle.pacienteId}`}
                </h3>
                <p className="text-xs text-slate-500">
                  DNI: {solicitudDetalle.pacienteDni || '-'} · Origen: {solicitudDetalle.origen} · Ingreso: {formatFechaCorta(solicitudDetalle.fechaCreacion)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSolicitudDetalle(null)}
                aria-label="Cerrar detalle"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 border border-slate-200">
                {badgePrioridad(
                  solicitudDetalle.prioridadEfectiva,
                  solicitudDetalle.estadoValidacion === 'VALIDADA',
                  solicitudDetalle.signosAlarma || solicitudDetalle.derivacionHumana,
                )}
                <div className="text-right">
                  <p className="text-[11px] text-slate-500">Sugerida inicial: <strong>{solicitudDetalle.prioridadSugerida}</strong></p>
                  {solicitudDetalle.prioridadValidada && (
                    <p className="text-[11px] text-blue-700">Validada clínica: <strong>{solicitudDetalle.prioridadValidada}</strong></p>
                  )}
                  {solicitudDetalle.profesionalValidadorNombre && (
                    <p className="text-[10px] text-slate-400">Por {solicitudDetalle.profesionalValidadorNombre}</p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Motivo de consulta</p>
                <p className="text-sm font-semibold text-slate-900">{solicitudDetalle.motivoConsulta}</p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 pt-2">Descripción completa de síntomas</p>
                <p className="text-xs leading-relaxed text-slate-700">
                  {solicitudDetalle.descripcionSintomas || 'El paciente no adjuntó detalles adicionales.'}
                </p>
              </div>

              {solicitudDetalle.observacionesClinicas && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-900">Observaciones del profesional</p>
                  <p className="mt-1 text-xs text-blue-950">{solicitudDetalle.observacionesClinicas}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap gap-2">
                  <SafeLink
                    to="/historias-clinicas"
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Historia Clínica
                  </SafeLink>
                  <SafeLink
                    to={`/pacientes/${solicitudDetalle.pacienteId}/odontograma`}
                    className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100"
                  >
                    <Stethoscope className="h-3.5 w-3.5" />
                    Odontograma
                  </SafeLink>
                </div>
                <div className="flex gap-2">
                  {canValidate && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = solicitudDetalle
                        setSolicitudDetalle(null)
                        setSolicitudParaValidar(target)
                        setNuevaPrioridad(target.prioridadEfectiva || 'AMARILLO')
                        setObservacionesValidacion(target.observacionesClinicas || '')
                      }}
                      className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      Validar prioridad
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSolicitudDetalle(null)}
                    className="rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nueva Consulta de Teletriaje en Vivo */}
      {showNuevaModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-blue-600" />
                  Nueva Consulta de Teletriaje
                </h3>
                <p className="text-xs text-slate-500">
                  Evaluación orientativa instantánea por síntomas (siempre sujeta a validación profesional).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNuevaModal(false)}
                aria-label="Cerrar modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Ejemplos rápidos para probar el semáforo:</p>
              <div className="flex flex-wrap gap-1.5">
                {EJEMPLOS_RAPIDOS.map((ej) => (
                  <button
                    key={ej.label}
                    type="button"
                    onClick={() => {
                      setNuevoMotivo(ej.motivo)
                      setNuevosSintomas(ej.sintomas)
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition hover:opacity-85 ${ej.badge}`}
                  >
                    {ej.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCrearSolicitud} className="space-y-4">
              <div>
                <label htmlFor="nuevaTriajePaciente" className="block text-xs font-semibold text-slate-700 mb-1">
                  Paciente
                </label>
                {pacientesList.length > 0 ? (
                  <select
                    id="nuevaTriajePaciente"
                    value={nuevaPacienteId}
                    onChange={(e) => setNuevaPacienteId(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                  >
                    {pacientesList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} {p.apellido} {p.dni ? `· DNI ${p.dni}` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="nuevaTriajePaciente"
                    type="number"
                    min="1"
                    value={nuevaPacienteId}
                    onChange={(e) => setNuevaPacienteId(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                  />
                )}
              </div>

              <div>
                <label htmlFor="nuevoMotivoTriaje" className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo de consulta *
                </label>
                <input
                  id="nuevoMotivoTriaje"
                  type="text"
                  required
                  value={nuevoMotivo}
                  onChange={(e) => setNuevoMotivo(e.target.value)}
                  placeholder="Ej. Cara hinchada con dolor fuerte y fiebre / Limpieza dental"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div>
                <label htmlFor="nuevosSintomasTriaje" className="block text-xs font-semibold text-slate-700 mb-1">
                  Descripción detallada de síntomas
                </label>
                <textarea
                  id="nuevosSintomasTriaje"
                  rows={3}
                  value={nuevosSintomas}
                  onChange={(e) => setNuevosSintomas(e.target.value)}
                  placeholder="Tiempo de evolución, fiebre, inflamación, sensibilidad al frío, traumatismo..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
                />
              </div>

              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  previewTriaje.prioridad === 'ROJO'
                    ? 'border-red-300 bg-red-50 text-red-900'
                    : previewTriaje.prioridad === 'AMARILLO'
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                }`}
              >
                <p className="font-bold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Prioridad orientativa sugerida: {previewTriaje.prioridad}
                  {previewTriaje.alarma ? ' · SIGNOS DE ALARMA' : ''}
                </p>
                <p className="mt-1">{previewTriaje.razon}</p>
                <p className="mt-1 text-[11px] opacity-80">
                  Ingresará en estado <strong>SUGERIDA</strong> hasta que un odontólogo la valide.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNuevaModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingSolicitud || !nuevoMotivo.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition-colors"
                >
                  {creatingSolicitud ? 'Registrando…' : 'Enviar a cola prioritaria'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal / Formulario de Validación de Prioridad Profesional */}
      {solicitudParaValidar && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
              Validación Profesional de Prioridad
            </h3>
            <p className="text-xs text-slate-500">
              Solicitud #{solicitudParaValidar.id} - Paciente: {solicitudParaValidar.pacienteNombre}
            </p>

            <form onSubmit={handleValidarPrioridad} className="space-y-4">
              <div>
                <label htmlFor="nuevaPrioridadSelect" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nueva Prioridad Clínica:
                </label>
                <select
                  id="nuevaPrioridadSelect"
                  value={nuevaPrioridad}
                  onChange={(e) => setNuevaPrioridad(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 font-medium"
                >
                  <option value="ROJO">Rojo (Urgente / Alta) - Alarma</option>
                  <option value="AMARILLO">Amarillo (Media / Prioritaria)</option>
                  <option value="VERDE">Verde (Baja / Consulta general)</option>
                </select>
              </div>

              <div>
                <label htmlFor="observacionesClinicasInput" className="block text-xs font-semibold text-slate-700 mb-1">
                  Observaciones Clínicas:
                </label>
                <textarea
                  id="observacionesClinicasInput"
                  rows={3}
                  value={observacionesValidacion}
                  onChange={(e) => setObservacionesValidacion(e.target.value)}
                  placeholder="Justificación del triaje o criterio médico..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSolicitudParaValidar(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors"
                >
                  Confirmar Validación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal / Formulario de Reserva Transaccional */}
      {solicitudParaReservar && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-600" />
              Reserva de Turno de Teletriaje
            </h3>
            <p className="text-xs text-slate-500">
              Solicitud #{solicitudParaReservar.id} - Paciente: {solicitudParaReservar.pacienteNombre}
            </p>

            {reservaConflictError && (
              <div className="bg-red-50 border border-red-300 text-red-800 p-3 rounded-xl text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Error en la reserva:</p>
                  <p>{reservaConflictError}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleConfirmarReserva} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="odontologoSelect" className="block text-xs font-semibold text-slate-700 mb-1">
                    {odontologosList.length > 0 ? 'Odontólogo:' : 'ID Odontólogo:'}
                  </label>
                  {odontologosList.length > 0 ? (
                    <select
                      id="odontologoSelect"
                      value={odontologoIdReserva}
                      onChange={(e) => setOdontologoIdReserva(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                      required
                    >
                      {odontologosList.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          Dr./Dra. {doc.nombre} {doc.apellido}
                          {doc.especialidad?.nombre ? ` · ${doc.especialidad.nombre}` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="odontologoSelect"
                      type="number"
                      min="1"
                      value={odontologoIdReserva}
                      onChange={(e) => setOdontologoIdReserva(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                      required
                    />
                  )}
                </div>

                <div>
                  <label htmlFor="fechaReservaInput" className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha del Turno:
                  </label>
                  <input
                    id="fechaReservaInput"
                    type="date"
                    value={fechaReserva}
                    onChange={(e) => setFechaReserva(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="horaReservaInput" className="block text-xs font-semibold text-slate-700 mb-1">
                    Horario {horariosLibres.length > 0 ? `(${horariosLibres.length} libres)` : ''}:
                  </label>
                  <select
                    id="horaReservaInput"
                    value={horaReserva}
                    onChange={(e) => setHoraReserva(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 font-mono"
                  >
                    {horarioOptions.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="motivoReservaInput" className="block text-xs font-semibold text-slate-700 mb-1">
                    Motivo:
                  </label>
                  <input
                    id="motivoReservaInput"
                    type="text"
                    value={motivoReserva}
                    onChange={(e) => setMotivoReserva(e.target.value)}
                    placeholder="Teletriaje prioritario"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                  />
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentimiento}
                    onChange={(e) => setConsentimiento(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    required
                  />
                  <span className="text-xs text-slate-700 font-medium">
                    He informado al paciente y registrado su <strong>consentimiento informado</strong> para la consulta remota por teletriaje.
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiereVideo}
                    onChange={(e) => setRequiereVideo(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-xs text-slate-600">
                    Generar enlace de sala virtual para videoconsulta si el proveedor está habilitado.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSolicitudParaReservar(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-xs"
                >
                  {loading ? 'Confirmando...' : 'Confirmar Reserva'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tarjeta de Confirmación de Reserva Exitosa */}
      {reservaConfirmada && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-6 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-emerald-900 text-base flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Reserva Transaccional Confirmada
            </h4>
            <button
              type="button"
              onClick={() => setReservaConfirmada(null)}
              className="text-xs text-emerald-700 hover:text-emerald-900 font-semibold"
            >
              Cerrar
            </button>
          </div>
          <p className="text-xs text-emerald-800">
            Turno #{reservaConfirmada.turnoId} asignado y confirmado para el paciente <strong>{reservaConfirmada.pacienteNombre}</strong> con el Dr./Dra. <strong>{reservaConfirmada.odontologoNombre}</strong> para el día <strong>{reservaConfirmada.fecha}</strong> a las <strong>{reservaConfirmada.hora}</strong>.
          </p>
          <div className="pt-1">
            {reservaConfirmada.enlaceFuncional && reservaConfirmada.enlaceVideo ? (
              <a
                href={reservaConfirmada.enlaceVideo}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs bg-emerald-700 text-white px-3 py-1.5 rounded-lg hover:bg-emerald-800 font-medium"
              >
                Abrir sala de teletriaje <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span className="text-xs text-slate-500 bg-white/80 px-2.5 py-1 rounded border border-emerald-200">
                Sala virtual: Pendiente de habilitación por proveedor de video.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default TeletriajePage

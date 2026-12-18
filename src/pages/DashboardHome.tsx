import { useContext, useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Camera,
  ClipboardCheck,
  ClipboardList,
  MessageCircle,
  ScanLine,
  Stethoscope,
  UserRoundCog,
  Users,
  Video,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import type { UserRole } from '../auth/role'
import { AuthContext } from '../auth/context'
import { apiRequest } from '../lib/api'

type StaffRole = Exclude<UserRole, 'PACIENTE'>
type Shortcut = { title: string; action: string; description: string; to: string; icon: typeof Users }
type ModuleItem = { label: string; to: string; icon: typeof Users }
type Dashboard = { eyebrow: string; title: string; description: string; shortcuts: Shortcut[]; modulesByRole: ModuleItem[] }
type Patient = { id: number; nombre: string; apellido: string; dni: string }
type Appointment = { id: number; fecha: string; hora: string; motivo: string; estado: string; paciente?: { nombre: string; apellido: string }; odontologo?: { id?: number; nombre: string; apellido: string } }
type Dentist = { id: number; nombre?: string; apellido?: string; email?: string; activo: boolean }
type Treatment = { id: number; descripcion: string; fecha: string; estado: string }

function localDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function formattedTodayLabel() {
  const label = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())
  return label.charAt(0).toUpperCase() + label.slice(1)
}

const DASHBOARDS: Record<StaffRole, Dashboard> = {
  ADMINISTRADOR: {
    eyebrow: 'Administración',
    title: 'Panel de administración',
    description: 'Accedé a los módulos de gestión administrativa, plantel profesional e informes operativos de la clínica.',
    shortcuts: [
      { title: 'Equipo de Odontólogos', action: 'Ver profesionales', description: 'Gestioná matrículas, especialidades y cuentas de odontólogos.', to: '/odontologos', icon: Stethoscope },
      { title: 'Personal y Directorio', action: 'Gestionar personal', description: 'Administrá el plantel auxiliar y el directorio unificado.', to: '/personal', icon: Users },
      { title: 'Gestión de Usuarios', action: 'Administrar cuentas', description: 'Controlá roles, accesos y cuentas activas del sistema.', to: '/usuarios', icon: UserRoundCog },
      { title: 'Informes operativos', action: 'Ver informes', description: 'Revisá métricas e informes operativos del consultorio.', to: '/informes', icon: BarChart3 },
    ],
    modulesByRole: [
      { label: 'Equipo de Odontólogos', to: '/odontologos', icon: Stethoscope },
      { label: 'Personal y Directorio', to: '/personal', icon: Users },
      { label: 'Gestión de usuarios', to: '/usuarios', icon: UserRoundCog },
      { label: 'Informes operativos', to: '/informes', icon: BarChart3 },
      { label: 'Asistente de Gestión IA', to: '/chatbot', icon: MessageCircle },
    ],
  },
  ODONTOLOGO: {
    eyebrow: 'Odontología',
    title: 'Espacio clínico',
    description: 'Tus herramientas clínicas disponibles, organizadas para continuar la atención con precisión.',
    shortcuts: [
      { title: 'Pacientes', action: 'Ver pacientes', description: 'Buscá las fichas de pacientes del consultorio.', to: '/pacientes', icon: Users },
      { title: 'Agenda de turnos', action: 'Ver agenda', description: 'Consultá los turnos programados del consultorio.', to: '/turnos', icon: CalendarDays },
      { title: 'Odontograma', action: 'Abrir odontograma', description: 'Registrá y consultá hallazgos por pieza dental.', to: '/odontograma', icon: ClipboardList },
      { title: 'Seguimiento', action: 'Revisar reportes', description: 'Leé las observaciones del paciente y dejá tu revisión.', to: '/seguimiento', icon: ClipboardCheck },
    ],
    modulesByRole: [
      { label: 'Agenda de turnos', to: '/turnos', icon: CalendarDays },
      { label: 'Historias clínicas', to: '/historias-clinicas', icon: ClipboardList },
      { label: 'Odontograma clínico', to: '/odontograma', icon: ClipboardList },
      { label: 'Seguimiento de pacientes', to: '/seguimiento', icon: ClipboardCheck },
      { label: 'Dra. Ziegler · Gemini', to: '/dra-ziegler', icon: ScanLine },
      { label: 'Copiloto Clínico IA', to: '/chatbot', icon: MessageCircle },
    ],
  },
  RECEPCIONISTA: {
    eyebrow: 'Recepción',
    title: 'Gestión de recepción',
    description: 'Organizá la agenda y la atención administrativa sin modificar registros clínicos profesionales.',
    shortcuts: [
      { title: 'Pacientes', action: 'Ver pacientes', description: 'Registrá y actualizá los datos de contacto.', to: '/pacientes', icon: Users },
      { title: 'Agenda de turnos', action: 'Ver agenda', description: 'Consultá disponibilidad y asigná turnos.', to: '/turnos', icon: CalendarDays },
      { title: 'Equipo de Odontólogos', action: 'Ver profesionales', description: 'Consultá matrículas y especialidades activas.', to: '/odontologos', icon: Stethoscope },
      { title: 'Teletriaje', action: 'Ver solicitudes', description: 'Gestioná reservas y prioridades en cola.', to: '/teletriaje', icon: Video },
    ],
    modulesByRole: [
      { label: 'Pacientes', to: '/pacientes', icon: Users },
      { label: 'Agenda de turnos', to: '/turnos', icon: CalendarDays },
      { label: 'Equipo de Odontólogos', to: '/odontologos', icon: Stethoscope },
      { label: 'Teletriaje', to: '/teletriaje', icon: Video },
      { label: 'Check-in facial', to: '/check-in', icon: Camera },
      { label: 'Asistente IA', to: '/chatbot', icon: MessageCircle },
    ],
  },
}

const METRIC_ACCENTS = [
  { border: 'border-l-blue-600', iconBg: 'bg-blue-50 text-blue-700' },
  { border: 'border-l-emerald-600', iconBg: 'bg-emerald-50 text-emerald-700' },
  { border: 'border-l-indigo-600', iconBg: 'bg-indigo-50 text-indigo-700' },
  { border: 'border-l-amber-600', iconBg: 'bg-amber-50 text-amber-700' },
] as const

type CheckinPatient = { id: number; nombre?: string; apellido?: string; dni?: string; telefono?: string | null; email?: string; fechaNacimiento?: string; demo?: boolean }

export function DashboardHome({ role, token = '' }: { role: UserRole | null; token?: string; onVerified?: (patient: CheckinPatient | null) => void }) {
  const auth = useContext(AuthContext)
  const session = auth?.session
  const [patients, setPatients] = useState<Patient[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [dentists, setDentists] = useState<Dentist[]>([])
  const [treatments, setTreatments] = useState<Treatment[]>([])
  const [loading, setLoading] = useState(true)
  const [partialError, setPartialError] = useState(false)

  useEffect(() => {
    if (!token || !role || role === 'PACIENTE') {
      setLoading(false)
      return
    }
    let active = true
    const controller = new AbortController()
    async function load() {
      let failed = false
      const safe = async <T,>(path: string): Promise<T[]> => {
        try {
          const result = await apiRequest<T[]>(path, { token, signal: controller.signal })
          if (!Array.isArray(result)) throw new Error('La respuesta de la API no tiene formato de lista.')
          return result
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'AbortError')) failed = true
          return []
        }
      }
      const [patientItems, appointmentItems, dentistItems, treatmentItems] = await Promise.all([
        safe<Patient>('/pacientes'),
        safe<Appointment>('/turnos'),
        role === 'ADMINISTRADOR' || role === 'ODONTOLOGO' ? safe<Dentist>('/odontologos') : Promise.resolve([]),
        role !== 'RECEPCIONISTA' ? safe<Treatment>('/tratamientos') : Promise.resolve([]),
      ])
      if (active) {
        setPatients(patientItems)
        setAppointments(appointmentItems)
        setDentists(dentistItems)
        setTreatments(treatmentItems)
        setPartialError(failed)
        setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
      controller.abort()
    }
  }, [role, token])

  if (!role || role === 'PACIENTE') {
    return <p role="alert" className="rounded-2xl border border-slate-200 bg-white p-6">Este panel no está disponible para tu cuenta.</p>
  }

  const dashboard = DASHBOARDS[role]
  const today = localDate()
  const todayLabel = formattedTodayLabel()
  const currentDentist = (() => {
    const uname = session?.username?.trim().toLowerCase()
    if (!uname) return undefined
    return (
      dentists.find(
        (d) =>
          (d.email && d.email.toLowerCase() === uname) ||
          ((d as { username?: string }).username && (d as { username?: string }).username!.toLowerCase() === uname),
      ) ??
      dentists.find(
        (d) =>
          (d.nombre && d.nombre.toLowerCase().includes(uname)) ||
          (d.apellido && uname.includes(d.apellido.toLowerCase())),
      )
    )
  })()
  const dentistAppointments = currentDentist
    ? appointments.filter(item => item.odontologo?.id === currentDentist.id)
    : appointments
  const todayAppointments = (role === 'ODONTOLOGO' && currentDentist ? dentistAppointments : appointments)
    .filter(item => item.fecha === today && item.estado !== 'CANCELADO')
    .sort((a, b) => a.hora.localeCompare(b.hora))
  const allUpcomingAppointments = (role === 'ODONTOLOGO' && currentDentist ? dentistAppointments : appointments)
    .filter(item => item.fecha >= today && item.estado !== 'CANCELADO')
    .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))
  const upcomingAppointments = allUpcomingAppointments.slice(0, 8)
  const activeTreatments = treatments.filter(item => item.estado !== 'COMPLETADO' && item.estado !== 'CANCELADO')

  const metrics =
    role === 'ADMINISTRADOR'
      ? [
          { label: 'Pacientes', value: patients.length, icon: Users, testId: 'metric-patients' },
          { label: 'Turnos hoy', value: todayAppointments.length, icon: CalendarDays, testId: 'metric-appointments' },
          { label: 'Odontólogos activos', value: dentists.filter(item => item.activo).length, icon: Stethoscope, testId: 'metric-dentists' },
          { label: 'Tratamientos activos', value: activeTreatments.length, icon: ClipboardList, testId: 'metric-treatments' },
        ]
      : role === 'ODONTOLOGO'
        ? [
            { label: 'Pacientes de la clínica', value: patients.length, icon: Users, testId: 'metric-patients' },
            { label: 'Turnos hoy', value: todayAppointments.length, icon: CalendarDays, testId: 'metric-appointments' },
            { label: 'Tratamientos activos', value: activeTreatments.length, icon: ClipboardList, testId: 'metric-treatments' },
            { label: 'Próximos turnos', value: allUpcomingAppointments.length, icon: CalendarDays, testId: 'metric-upcoming' },
          ]
        : [
            { label: 'Pacientes registrados', value: patients.length, icon: Users, testId: 'metric-patients' },
            { label: 'Turnos hoy', value: todayAppointments.length, icon: CalendarDays, testId: 'metric-appointments' },
          ]

  const displayedAppointments = role === 'ADMINISTRADOR' ? todayAppointments : upcomingAppointments

  return (
    <div className="space-y-5 text-slate-900">
      {/* Hero welcome banner */}
      <section className="card relative overflow-hidden rounded-2xl border border-slate-200 bg-white/90 px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-700">
                NovaDent · {dashboard.eyebrow}
              </span>
              <span className="text-xs font-medium text-slate-500">{todayLabel}</span>
            </div>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              {dashboard.title}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
              {dashboard.description}
            </p>
          </div>
          {session?.username && (
            <div className="hidden rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-right sm:block">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Sesión activa</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{session.username}</p>
            </div>
          )}
        </div>
      </section>

      {partialError ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm font-medium text-amber-900">
          No se pudieron cargar todos los datos del panel. Algunas cifras pueden estar incompletas.
        </p>
      ) : null}

      {/* KPI metrics grid */}
      <section aria-label="Resumen del consultorio" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value, icon: Icon, testId }, index) => {
          const accent = METRIC_ACCENTS[index % METRIC_ACCENTS.length]
          return (
            <div
              key={label}
              data-testid={testId}
              className={`card flex min-h-24 items-center gap-4 rounded-2xl border border-l-4 border-slate-200 bg-white/90 p-4.5 transition-all hover:-translate-y-0.5 hover:shadow-md ${accent.border}`}
            >
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${accent.iconBg}`}>
                <Icon aria-hidden="true" className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-600">{label}</p>
                <p className="kpi-value tabular-nums mt-0.5 text-3xl font-extrabold leading-none text-slate-950">
                  {loading ? '…' : value}
                </p>
              </div>
            </div>
          )
        })}
      </section>

      {/* Primary live panels */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card flex flex-col rounded-2xl border border-slate-200 bg-white/90 p-5">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-950 sm:text-lg">
                <CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-600" />
                <span className="truncate">
                  {role === 'RECEPCIONISTA'
                    ? 'Agenda de la clínica'
                    : role === 'ODONTOLOGO'
                      ? currentDentist
                        ? `Próximos turnos · Dr. ${currentDentist.nombre} ${currentDentist.apellido}`
                        : 'Próximos turnos de la clínica'
                      : 'Turnos de hoy'}
                </span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                {role === 'ODONTOLOGO'
                  ? currentDentist
                    ? `Turnos asignados al profesional (${upcomingAppointments.length} agendados).`
                    : 'No pudimos vincular tu usuario con un odontólogo específico; mostrando agenda general de la clínica.'
                  : 'Turnos actualizados en la agenda clínica.'}
              </p>
            </div>
            {displayedAppointments.length > 0 && (
              <span className="tabular-nums shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                {displayedAppointments.length}
              </span>
            )}
          </div>

          <div className="flex-1">
            {loading ? (
              <p className="mt-4 text-sm text-slate-600">Cargando turnos…</p>
            ) : displayedAppointments.length === 0 ? (
              <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm text-slate-600">
                No hay turnos para mostrar.
              </p>
            ) : (
              <ol className="mt-2 divide-y divide-slate-200">
                {displayedAppointments.map(item => (
                  <li
                    key={item.id}
                    className="list-row grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-2.5 text-sm"
                  >
                    <time className="tabular-nums font-bold text-slate-900">{item.hora.slice(0, 5)} hs</time>
                    <div className="min-w-0">
                      <span className="block truncate font-semibold text-slate-950">
                        {item.paciente ? `${item.paciente.nombre} ${item.paciente.apellido}` : 'Paciente'}
                      </span>
                      <span className="block truncate text-xs text-slate-600">
                        {item.motivo || 'Consulta'}
                        {item.odontologo && !currentDentist ? ` · Dr. ${item.odontologo.nombre} ${item.odontologo.apellido}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={
                          item.estado === 'CONFIRMADO'
                            ? 'badge-dado'
                            : 'rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800'
                        }
                      >
                        {item.estado === 'CONFIRMADO' ? 'Confirmado' : item.estado}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {(role === 'ODONTOLOGO' || role === 'RECEPCIONISTA') && (
            <div className="mt-3 border-t border-slate-200 pt-3">
              <Link
                to="/turnos"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 transition-colors hover:underline"
              >
                Ver agenda y horarios completos de turnos
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </section>

        <section className="card flex flex-col rounded-2xl border border-slate-200 bg-white/90 p-5">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-950 sm:text-lg">
              {role === 'RECEPCIONISTA' ? (
                <Users aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-600" />
              ) : (
                <ClipboardList aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-600" />
              )}
              <span>
                {role === 'RECEPCIONISTA'
                  ? 'Pacientes registrados'
                  : role === 'ODONTOLOGO'
                    ? 'Pacientes del consultorio'
                    : 'Tratamientos registrados'}
              </span>
            </h3>
            {!loading && (
              <span className="tabular-nums shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                {role === 'ADMINISTRADOR' ? treatments.length : patients.length}
              </span>
            )}
          </div>

          <div className="flex-1">
            {loading ? (
              <p className="mt-4 text-sm text-slate-600">Cargando…</p>
            ) : role === 'RECEPCIONISTA' || role === 'ODONTOLOGO' ? (
              patients.length === 0 ? (
                <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm text-slate-600">
                  No hay pacientes registrados.
                </p>
              ) : (
                <ol className="mt-2 divide-y divide-slate-200">
                  {patients.slice(0, 5).map(item => (
                    <li
                      key={item.id}
                      className="list-row flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm"
                    >
                      <span className="truncate font-semibold text-slate-950">
                        {item.nombre} {item.apellido}
                      </span>
                      <span className="tabular-nums shrink-0 text-xs font-medium text-slate-600">
                        DNI {item.dni}
                      </span>
                    </li>
                  ))}
                </ol>
              )
            ) : treatments.length === 0 ? (
              <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm text-slate-600">
                No hay tratamientos registrados.
              </p>
            ) : (
              <ol className="mt-2 divide-y divide-slate-200">
                {treatments.slice(0, 5).map(item => (
                  <li
                    key={item.id}
                    className="list-row flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm"
                  >
                    <span className="truncate font-semibold text-slate-950">{item.descripcion}</span>
                    <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {item.estado}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {role !== 'ADMINISTRADOR' ? (
            <div className="mt-3 border-t border-slate-200 pt-3">
              <Link
                to="/pacientes"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 transition-colors hover:underline"
              >
                Ver pacientes →
              </Link>
            </div>
          ) : null}
        </section>
      </div>

      {/* Role shortcuts grid */}
      <section aria-labelledby="available-modules-title">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 id="available-modules-title" className="text-lg font-bold text-slate-950">
              Accesos rápidos
            </h3>
            <p className="text-xs text-slate-600">Atajos directos a tus flujos principales de trabajo.</p>
          </div>
          <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
            {dashboard.eyebrow}
          </span>
        </div>

        <div data-testid="role-shortcut-grid" className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {dashboard.shortcuts.map(({ title, action, description, to, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="card group flex min-h-40 flex-col justify-between rounded-2xl border border-slate-200 bg-white/90 p-5 transition-all hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 transition-colors group-hover:bg-blue-600 group-hover:text-white">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-5 w-5 text-slate-400 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-blue-700"
                />
              </div>
              <div className="mt-4">
                <h4 className="text-base font-bold text-slate-950">{title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{description}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                  {action} →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Enabled modules */}
      <section className="card rounded-2xl border border-slate-200 bg-white/90 p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-950">
            <CalendarDays aria-hidden="true" className="h-5 w-5 text-blue-700" />
            Módulos habilitados
          </h3>
          <p className="text-xs text-slate-600">Navegación directa a todas tus secciones.</p>
        </div>
        <ul className="mt-3.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {dashboard.modulesByRole.map(({ label, to, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-sm font-semibold text-slate-900 transition-all hover:border-blue-300 hover:bg-blue-50/70"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-700" />
                  <span className="truncate">{label}</span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

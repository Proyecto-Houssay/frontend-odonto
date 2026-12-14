import { LogOut, Menu, MoonStar, Sun } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { roleFromToken } from '../../auth/role'
import { NotificationCenter } from './NotificationCenter'
import { useTheme } from '../../lib/useTheme'

interface NavbarProps {
  onToggleSidebar: () => void
}

const roleLabels = {
  ADMINISTRADOR: 'Administración',
  ODONTOLOGO: 'Odontología',
  RECEPCIONISTA: 'Recepción',
  PACIENTE: 'Paciente',
}

type RouteMeta = { title: string; subtitle: string }

function resolveRouteMeta(pathname: string): RouteMeta {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return { title: 'Panel principal', subtitle: 'Resumen operativo del consultorio' }
  if (path.includes('/odontograma')) return { title: 'Odontograma', subtitle: 'Registro y seguimiento por pieza dental' }
  if (path.startsWith('/pacientes')) return { title: 'Pacientes', subtitle: 'Fichas y datos de contacto' }
  if (path.startsWith('/turnos')) return { title: 'Agenda y Turnos', subtitle: 'Horarios, citas y disponibilidad' }
  if (path.startsWith('/historias-clinicas')) return { title: 'Historias clínicas', subtitle: 'Evoluciones y documentación clínica' }
  if (path.startsWith('/teletriaje')) return { title: 'Teletriaje', subtitle: 'Priorización y consultas virtuales' }
  if (path.startsWith('/centro-inteligente')) return { title: 'Centro inteligente', subtitle: 'Indicadores clínicos asistidos' }
  if (path.startsWith('/dra-ziegler') || path.startsWith('/dr-annie')) {
    return { title: 'Dra. Ziegler · Diagnóstico IA', subtitle: 'Análisis de imágenes y apoyo clínico' }
  }
  if (path.startsWith('/chatbot')) return { title: 'Novi IA', subtitle: 'Consultas rápidas y base de conocimiento' }
  if (path.startsWith('/personal')) return { title: 'Personal y Directorio', subtitle: 'Equipo auxiliar y contactos internos' }
  if (path.startsWith('/odontologos')) return { title: 'Odontólogos', subtitle: 'Plantel profesional y especialidades' }
  if (path.startsWith('/usuarios')) return { title: 'Gestión de usuarios', subtitle: 'Cuentas, roles y permisos' }
  if (path.startsWith('/informes')) return { title: 'Informes', subtitle: 'Métricas e indicadores de gestión' }
  if (path.startsWith('/seguimiento')) return { title: 'Seguimiento dental', subtitle: 'Reportes y evolución de pacientes' }
  if (path.startsWith('/check-in')) return { title: 'Check-in facial', subtitle: 'Recepción y verificación biométrica' }
  if (path.startsWith('/mi-cuenta')) return { title: 'Mi cuenta', subtitle: 'Perfil personal y buzón de mensajes' }
  return { title: 'Panel principal', subtitle: 'Consultorio odontológico' }
}

export function Navbar({ onToggleSidebar }: NavbarProps) {
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { theme, toggleTheme } = useTheme()
  const role = session?.role || roleFromToken(session?.token || '')
  const initials = (session?.username || 'U').slice(0, 2).toUpperCase()
  const routeMeta = resolveRouteMeta(location.pathname)

  const handleLogout = () => {
    logout()
    navigate('/', { replace: true })
  }

  return (
    <header className="app-topbar sticky top-0 z-30 flex min-h-16 items-center justify-between gap-4 border-b border-slate-200 px-4 py-2.5 backdrop-blur-xl lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="rounded-xl p-2 text-slate-700 transition-colors hover:bg-slate-200/70 hover:text-slate-950 lg:hidden"
          aria-label="Abrir menú"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-700">
            <span>NovaDent</span>
            <span aria-hidden="true" className="text-slate-400">/</span>
            <span className="truncate">{role ? roleLabels[role] : 'Sistema odontológico'}</span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <h1 className="truncate text-lg font-extrabold text-slate-950 sm:text-xl">
              {routeMeta.title}
            </h1>
            <span className="hidden truncate text-xs font-medium text-slate-500 xl:inline">
              {routeMeta.subtitle}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Selector de tema */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-xs transition-all ${
            theme === 'dark'
              ? 'border-slate-700 bg-slate-900 text-white hover:bg-slate-800'
              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
          }`}
        >
          {theme === 'dark' ? (
            <Sun aria-hidden="true" className="h-4 w-4 text-amber-300" />
          ) : (
            <MoonStar aria-hidden="true" className="h-4 w-4 text-slate-800" />
          )}
          <span className="hidden md:inline">{theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}</span>
        </button>

        <NotificationCenter />

        <Link
          to="/mi-cuenta"
          title="Ir a Mi Cuenta y Buzón de Mensajes"
          aria-label="Mi Cuenta y Buzón de Mensajes"
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white/85 p-1 pr-3 shadow-2xs transition-all hover:border-blue-300 hover:shadow-xs"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
            {initials}
          </span>
          <span className="hidden min-w-0 sm:block">
            <span className="block max-w-36 truncate text-xs font-bold leading-tight text-slate-900">
              {session?.username}
            </span>
            {role && (
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {roleLabels[role]}
              </span>
            )}
          </span>
        </Link>

        {/* Botón Salir en rojo de alto contraste */}
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Cerrar sesión"
          style={{ backgroundColor: '#dc2626', color: '#ffffff', borderColor: '#b91c1c' }}
          className="flex min-h-10 items-center gap-2 rounded-xl border border-red-700 bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-all hover:bg-red-700"
        >
          <LogOut aria-hidden="true" className="h-4 w-4 text-white" />
          <span className="hidden sm:inline">Salir</span>
        </button>
      </div>
    </header>
  )
}

import type { ElementType } from 'react'
import { NavLink } from 'react-router-dom'
import {
  BarChart3,
  CalendarDays,
  Camera,
  ClipboardCheck,
  ClipboardList,
  Contact2,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  Sparkles,
  Stethoscope,
  UserCircle2,
  Users,
  UserRoundCog,
  Video,
  X,
} from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import { roleFromToken, type UserRole } from '../../auth/role'
import { NoviTooth } from '../chatbot/NoviTooth'
import { NovadentBrand } from '../brand/NovadentBrand'

interface SidebarProps {
  isOpen: boolean
  isCollapsed?: boolean
  onToggleCollapse?: () => void
  onClose: () => void
}

type StaffRole = Exclude<UserRole, 'PACIENTE'>
type NavGroupKey = 'resumen' | 'clinica' | 'ia' | 'admin' | 'cuenta'
type NavItem = { label: string; to: string; icon: ElementType; roles: StaffRole[]; group: NavGroupKey }

const STAFF_ROLES: StaffRole[] = ['ADMINISTRADOR', 'ODONTOLOGO', 'RECEPCIONISTA']

const NAV_GROUPS: Array<{ key: NavGroupKey; label: string }> = [
  { key: 'resumen', label: 'Resumen' },
  { key: 'clinica', label: 'Gestión clínica' },
  { key: 'ia', label: 'Asistencia IA' },
  { key: 'admin', label: 'Administración' },
  { key: 'cuenta', label: 'Cuenta' },
]

const navItems: NavItem[] = [
  { label: 'Inicio', to: '/', icon: LayoutDashboard, roles: STAFF_ROLES, group: 'resumen' },
  { label: 'Pacientes', to: '/pacientes', icon: Users, roles: ['ODONTOLOGO', 'RECEPCIONISTA'], group: 'clinica' },
  { label: 'Turnos', to: '/turnos', icon: CalendarDays, roles: ['ODONTOLOGO', 'RECEPCIONISTA'], group: 'clinica' },
  { label: 'Teletriaje', to: '/teletriaje', icon: Video, roles: ['ODONTOLOGO', 'RECEPCIONISTA'], group: 'clinica' },
  { label: 'Historias Clínicas', to: '/historias-clinicas', icon: ClipboardList, roles: ['ODONTOLOGO'], group: 'clinica' },
  { label: 'Odontograma', to: '/odontograma', icon: ClipboardList, roles: ['ODONTOLOGO'], group: 'clinica' },
  { label: 'Seguimiento', to: '/seguimiento', icon: ClipboardCheck, roles: ['ODONTOLOGO'], group: 'clinica' },
  { label: 'Check-in facial', to: '/check-in', icon: Camera, roles: STAFF_ROLES, group: 'clinica' },
  { label: 'Centro inteligente', to: '/centro-inteligente', icon: Sparkles, roles: ['ODONTOLOGO'], group: 'ia' },
  { label: 'Dra. Ziegler · Gemini', to: '/dra-ziegler', icon: ScanLine, roles: ['ODONTOLOGO'], group: 'ia' },
  { label: 'Novi IA', to: '/chatbot', icon: NoviTooth, roles: STAFF_ROLES, group: 'ia' },
  { label: 'Odontólogos', to: '/odontologos', icon: Stethoscope, roles: ['ADMINISTRADOR', 'RECEPCIONISTA'], group: 'admin' },
  { label: 'Personal y Directorio', to: '/personal', icon: Contact2, roles: ['ADMINISTRADOR'], group: 'admin' },
  { label: 'Gestión de Usuarios', to: '/usuarios', icon: UserRoundCog, roles: ['ADMINISTRADOR'], group: 'admin' },
  { label: 'Informes', to: '/informes', icon: BarChart3, roles: ['ADMINISTRADOR'], group: 'admin' },
  { label: 'Mi Cuenta y Mensajes', to: '/mi-cuenta', icon: UserCircle2, roles: STAFF_ROLES, group: 'cuenta' },
]

const roleLabel: Record<StaffRole, string> = {
  ADMINISTRADOR: 'Administración',
  ODONTOLOGO: 'Odontología',
  RECEPCIONISTA: 'Recepción',
}

export function Sidebar({ isOpen, isCollapsed = false, onToggleCollapse, onClose }: SidebarProps) {
  const { session } = useAuth()
  const role = session?.role || roleFromToken(session?.token || '')
  const staffRole = role && role !== 'PACIENTE' ? role : null
  const visibleItems = navItems.filter(item => staffRole && item.roles.includes(staffRole))
  const groupedSections = NAV_GROUPS.map(group => ({
    ...group,
    items: visibleItems.filter(item => item.group === group.key),
  })).filter(group => group.items.length > 0)
  const initials = (session?.username || 'ND').slice(0, 2).toUpperCase()

  return (
    <>
      {isOpen ? (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs transition-opacity lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}
      <aside
        className={`sidebar fixed inset-y-0 left-0 z-50 flex w-72 shrink-0 flex-col border-r border-slate-200 backdrop-blur-xl transition-all duration-300 lg:static lg:z-auto lg:translate-x-0 ${
          isCollapsed ? 'lg:w-20' : 'lg:w-72'
        } ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className={`flex items-center border-b border-slate-200 py-5 ${isCollapsed ? 'justify-between px-5 lg:justify-center lg:px-3' : 'justify-between gap-2 px-5'}`}>
          <div className={isCollapsed ? 'lg:hidden' : ''}>
            <NovadentBrand compact />
          </div>
          <div className="flex items-center gap-1">
            {onToggleCollapse ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 lg:inline-flex"
                aria-label={isCollapsed ? 'Desplegar barra lateral' : 'Plegar barra lateral'}
                title={isCollapsed ? 'Desplegar barra lateral' : 'Plegar barra lateral'}
              >
                {isCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 lg:hidden"
              aria-label="Cerrar menú"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <nav aria-label="Navegación principal" data-tour="staff-navigation" className="flex-1 overflow-y-auto px-3.5 py-4">
          <div className="space-y-5">
            {groupedSections.map(section => (
              <div key={section.key}>
                <p className={`mb-1.5 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 ${isCollapsed ? 'lg:hidden' : ''}`}>
                  {section.label}
                </p>
                <div className="space-y-0.5">
                  {section.items.map(({ label, to, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === '/' || to === '/informes'}
                      title={isCollapsed ? label : undefined}
                      data-tour={`nav-${to.replace(/^\//, '') || 'inicio'}`}
                      onClick={() => {
                        if (window.innerWidth < 1024) onClose()
                      }}
                      className={({ isActive }) =>
                        `sidebar-item group flex min-h-10 items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-all ${
                          isCollapsed ? 'lg:justify-center lg:px-2' : ''
                        } ${
                          isActive
                            ? 'active border-blue-700/80 font-bold shadow-xs'
                            : 'border-transparent font-medium hover:border-slate-200/80'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            aria-hidden="true"
                            strokeWidth={isActive ? 2.25 : 1.85}
                            className="h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105"
                          />
                          <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>{label}</span>
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </nav>

        <div className="border-t border-slate-200 p-3.5">
          <div className={`flex items-center gap-3 rounded-xl border border-slate-200 bg-white/80 px-3 py-2.5 shadow-2xs ${isCollapsed ? 'lg:justify-center lg:px-2' : ''}`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold tracking-wide text-white shadow-xs">
              {initials}
            </span>
            <div className={`min-w-0 flex-1 ${isCollapsed ? 'lg:hidden' : ''}`}>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                <p className="truncate text-xs font-bold text-slate-900">
                  {session?.username || 'Sesión activa'}
                </p>
              </div>
              <p className="mt-0.5 truncate text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                {staffRole ? roleLabel[staffRole] : 'NovaDent'}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}

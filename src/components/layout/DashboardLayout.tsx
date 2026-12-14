import React, { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Navbar } from './Navbar'
import { ChatbotFloatingWidget } from '../chatbot/ChatbotFloatingWidget'
import { useAuth } from '../../auth/useAuth'
import { RoleAwareTour, type TourStep } from '../onboarding/RoleAwareTour'

const STAFF_TOUR_STEPS: TourStep[] = [
  {
    id: 'staff-navigation',
    target: '[data-tour="staff-navigation"]',
    title: 'Gestioná tu clínica',
    description: 'Encontrá los módulos habilitados para tu rol desde esta navegación.',
    roles: ['ADMINISTRADOR', 'ODONTOLOGO', 'RECEPCIONISTA'],
  },
  {
    id: 'nav-turnos',
    target: '[data-tour="nav-turnos"]',
    title: 'Agenda y turnos',
    description: 'Consultá disponibilidad, asigná nuevos turnos y organizá la agenda diaria.',
    roles: ['ADMINISTRADOR', 'ODONTOLOGO', 'RECEPCIONISTA'],
  },
  {
    id: 'nav-pacientes',
    target: '[data-tour="nav-pacientes"]',
    title: 'Pacientes y obras sociales',
    description: 'Registrá pacientes, actualizá sus datos y gestioná su cobertura médica.',
    roles: ['ADMINISTRADOR', 'ODONTOLOGO', 'RECEPCIONISTA'],
  },
  {
    id: 'nav-odontograma',
    target: '[data-tour="nav-odontograma"]',
    title: 'Odontograma clínico',
    description: 'Registrá diagnósticos, tratamientos por pieza dental y firma del profesional.',
    roles: ['ADMINISTRADOR', 'ODONTOLOGO'],
  },
  {
    id: 'nav-historias-clinicas',
    target: '[data-tour="nav-historias-clinicas"]',
    title: 'Historias clínicas',
    description: 'Accedé al historial completo y evolución clínica de cada paciente.',
    roles: ['ADMINISTRADOR', 'ODONTOLOGO'],
  },
  {
    id: 'nav-informes',
    target: '[data-tour="nav-informes"]',
    title: 'Reportes e insumos',
    description: 'Supervisá métricas operativas, stock de insumos y rendimiento general.',
    roles: ['ADMINISTRADOR'],
  },
  {
    id: 'chatbot-widget',
    target: '[data-tour="chatbot-widget"]',
    title: 'Novi IA',
    description: 'Consultá dudas operativas o pedile ayuda rápida al asistente desde cualquier pantalla.',
    roles: ['ADMINISTRADOR', 'ODONTOLOGO', 'RECEPCIONISTA'],
  },
]

export const DashboardLayout: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const location = useLocation()
  const { session } = useAuth()
  const isChatbotRoute = location.pathname.startsWith('/chatbot')

  return (
    <div className="clinic-backdrop app-container relative flex min-h-screen">
      {/* Barra lateral de navegación */}
      <Sidebar
        isOpen={isSidebarOpen}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(prev => !prev)}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Contenedor vertical derecho */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior de navegación */}
        <Navbar onToggleSidebar={() => setIsSidebarOpen(prev => !prev)} />

        {/* Ventana dinámica donde se inyectan las vistas de cada módulo */}
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1680px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Widget flotante del Chatbot IA adaptado por rol en todo el sistema salvo en la vista completa */}
      {!isChatbotRoute && <ChatbotFloatingWidget />}
      {session?.role && session.role !== 'PACIENTE' ? (
        <RoleAwareTour role={session.role} version="onboarding-v1" steps={STAFF_TOUR_STEPS} />
      ) : null}
    </div>
  )
}

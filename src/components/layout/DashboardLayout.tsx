import React, { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Navbar } from './Navbar'
import { ChatbotFloatingWidget } from '../chatbot/ChatbotFloatingWidget'

export const DashboardLayout: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const location = useLocation()
  const isChatbotRoute = location.pathname.startsWith('/chatbot')

  return (
    <div className="clinic-backdrop app-container flex min-h-screen relative">
      {/* Barra lateral de navegación */}
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Contenedor vertical derecho */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Barra superior de navegación */}
        <Navbar onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)} />

        {/* Ventana dinámica donde se inyectan las vistas de cada módulo */}
        <main className="flex-1 overflow-y-auto p-3 pb-24 sm:p-5 sm:pb-24 lg:p-6 lg:pb-24">
          <div className="mx-auto w-full max-w-[1800px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Widget flotante del Chatbot IA adaptado por rol en todo el sistema salvo en la vista completa */}
      {!isChatbotRoute && <ChatbotFloatingWidget />}
    </div>
  )
}

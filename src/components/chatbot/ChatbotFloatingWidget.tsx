import React, { useState } from 'react'
import { X, ChevronDown } from 'lucide-react'
import { ChatbotPage } from '../../pages/ChatbotPage'
import { NoviTooth } from './NoviTooth'

export const ChatbotFloatingWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end">
      {/* Floating assistant panel */}
      {isOpen && (
        <div className="mb-3.5 max-h-[calc(100dvh-6rem)] w-[calc(100vw-1.5rem)] sm:w-[440px] md:w-[480px] max-w-[480px] overflow-y-auto rounded-3xl border border-slate-200/90 bg-white/95 shadow-2xl ring-1 ring-slate-900/5 backdrop-blur-xl animate-in fade-in slide-in-from-bottom-5 duration-200">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800/80 bg-gradient-to-r from-slate-900 via-slate-900 to-blue-950 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 text-white shadow-xs">
                <NoviTooth size={28} />
              </span>
              <div className="leading-tight">
                <p className="text-[13px] font-semibold tracking-tight text-white">Novi IA</p>
                <p className="flex items-center gap-1.5 text-[11px] text-slate-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  NovaDent · Asistente dental
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Minimizar asistente"
              aria-label="Minimizar asistente"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="p-3.5">
            <ChatbotPage compact />
          </div>
        </div>
      )}

      {/* Floating launcher button */}
      <button
        type="button"
        data-tour="chatbot-widget"
        onClick={() => setIsOpen(!isOpen)}
        className="group relative flex items-center gap-2.5 rounded-full bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-600 px-4.5 py-3 text-sm font-semibold text-white shadow-lg ring-1 ring-white/20 transition-all duration-200 hover:-translate-y-0.5 hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-blue-500/30"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Cerrar Novi IA' : 'Abrir Novi IA'}
        title={isOpen ? 'Cerrar Novi IA' : 'Abrir Novi IA'}
      >
        {isOpen ? (
          <>
            <X className="h-5 w-5" aria-hidden="true" />
            <span>Cerrar Novi IA</span>
          </>
        ) : (
          <>
            <NoviTooth size={34} />
            <span>Novi IA</span>
          </>
        )}
      </button>
    </div>
  )
}

import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  ClipboardList,
  LoaderCircle,
  Pill,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react'
import { apiRequest } from '../../lib/api'

type PacienteInfo = {
  id: number
  nombre: string
  apellido: string
  dni: string
  telefono?: string | null
}

type DiagnosticoBrief = {
  id: number
  fecha: string
  descripcion: string
  tratamientos?: Array<{ id: number; descripcion: string; estado?: string }>
}

type HistoriaDetalleBrief = {
  id: number
  fechaApertura: string
  observaciones?: string | null
  diagnosticos?: DiagnosticoBrief[]
}

type TriajeBrief = {
  id: number
  motivoConsulta: string
  prioridadEfectiva: string
  estadoValidacion: string
  signosAlarma: boolean
  fechaCreacion?: string
}

type TurnoBrief = {
  id: number
  fecha: string
  hora: string
  motivo?: string
  estado?: string
  odontologo?: { nombre?: string; apellido?: string }
}

type OdontogramaBrief = {
  id?: number
  totalPresupuesto?: number
  moneda?: string
  dientes?: Array<{ numero?: number; afeccion?: string; tratamiento?: string }>
}

interface BriefingModalProps {
  historiaId: number
  pacienteId: number
  paciente?: PacienteInfo
  observaciones?: string | null
  alertas: string[]
  token?: string
  onClose: () => void
  onOpenReceta: () => void
  onOpenRadiografias: () => void
}

export const BriefingModal: React.FC<BriefingModalProps> = ({
  historiaId,
  pacienteId,
  paciente,
  observaciones,
  alertas,
  token,
  onClose,
  onOpenReceta,
  onOpenRadiografias,
}) => {
  const [loading, setLoading] = useState(true)
  const [detalle, setDetalle] = useState<HistoriaDetalleBrief | null>(null)
  const [triajes, setTriajes] = useState<TriajeBrief[]>([])
  const [turnos, setTurnos] = useState<TurnoBrief[]>([])
  const [odontograma, setOdontograma] = useState<OdontogramaBrief | null>(null)

  useEffect(() => {
    let alive = true
    const loadBriefing = async () => {
      setLoading(true)
      const [detRes, triRes, turRes, odoRes] = await Promise.allSettled([
        apiRequest<HistoriaDetalleBrief>(`/historias-clinicas/${historiaId}/detalle`, { token }),
        apiRequest<TriajeBrief[]>(`/teletriaje/solicitudes/paciente/${pacienteId}`, { token }),
        apiRequest<TurnoBrief[]>(`/turnos/paciente/${pacienteId}`, { token }),
        apiRequest<OdontogramaBrief[]>(`/odontograma/paciente/${pacienteId}`, { token }),
      ])
      if (!alive) return
      if (detRes.status === 'fulfilled') setDetalle(detRes.value)
      if (triRes.status === 'fulfilled' && Array.isArray(triRes.value)) setTriajes(triRes.value)
      if (turRes.status === 'fulfilled' && Array.isArray(turRes.value)) setTurnos(turRes.value)
      if (odoRes.status === 'fulfilled') {
        const val = odoRes.value
        setOdontograma(Array.isArray(val) ? val[0] || null : (val as unknown as OdontogramaBrief))
      }
      setLoading(false)
    }
    void loadBriefing()
    return () => { alive = false }
  }, [historiaId, pacienteId, token])

  const nombrePaciente = paciente ? `${paciente.nombre} ${paciente.apellido}` : `Paciente #${pacienteId}`
  const diagnosticos = detalle?.diagnosticos || []
  const ultimoDiagnostico = diagnosticos[diagnosticos.length - 1]
  const tratamientosActivos = diagnosticos
    .flatMap((d) => d.tratamientos || [])
    .filter((t) => t.estado !== 'COMPLETADO' && t.estado !== 'CANCELADO')

  const today = new Date().toISOString().slice(0, 10)
  const proximoTurno = turnos
    .filter((t) => t.fecha >= today && !/cancel|anulad/i.test(t.estado || ''))
    .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))[0]
  const ultimoTriaje = triajes[0]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 px-6 py-5 text-white flex items-start justify-between gap-3 shrink-0">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
              <Sparkles className="h-3 w-3" /> Briefing Pre-Consulta · 10 segundos
            </p>
            <h3 className="mt-2 text-xl font-extrabold text-white">{nombrePaciente}</h3>
            <p className="text-xs text-blue-200">
              DNI: {paciente?.dni || '-'} · Ficha Clínica #{historiaId}
              {paciente?.telefono ? ` · Tel: ${paciente.telefono}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar briefing"
            className="rounded-lg p-1.5 text-blue-200 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <LoaderCircle className="h-5 w-5 animate-spin text-blue-600" />
              Consolidando alertas, teletriaje, turnos y odontograma…
            </div>
          ) : (
            <>
              {/* 1. Banner de seguridad médica */}
              {alertas.length > 0 ? (
                <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 flex items-start gap-3">
                  <AlertTriangle className="h-6 w-6 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-rose-900">
                      Atención antes de anestesiar o medicar
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {alertas.map((a) => (
                        <span key={a} className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          {a}
                        </span>
                      ))}
                    </div>
                    {observaciones && <p className="mt-2 text-xs text-rose-900/90 leading-relaxed">{observaciones}</p>}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center gap-2.5 text-xs text-emerald-900 font-semibold">
                  <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
                  Sin alertas médicas críticas detectadas en antecedentes.
                </div>
              )}

              {/* Cuadrícula ejecutiva de 3 tarjetas */}
              <div className="grid gap-4 md:grid-cols-3">
                {/* 2. Último diagnóstico y tratamientos activos */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                    <ClipboardList className="h-4 w-4 text-amber-600" />
                    Tratamientos activos ({tratamientosActivos.length})
                  </h4>
                  {tratamientosActivos.length > 0 ? (
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {tratamientosActivos.slice(0, 3).map((t) => (
                        <li key={t.id} className="rounded-lg bg-white p-2 border border-slate-200">
                          <span className="font-semibold block">{t.descripcion}</span>
                          <span className="text-[10px] font-bold text-blue-700">{t.estado}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500">Sin tratamientos en curso registrados.</p>
                  )}
                  {ultimoDiagnostico && (
                    <p className="border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                      <strong>Último diagnóstico:</strong> {ultimoDiagnostico.descripcion}
                    </p>
                  )}
                </div>

                {/* 3. Teletriaje y Próximo Turno */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-800">
                    <Activity className="h-4 w-4 text-blue-600" />
                    Teletriaje &amp; Agenda
                  </h4>
                  {ultimoTriaje ? (
                    <div className="rounded-lg bg-white p-2.5 border border-slate-200 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">Último Teletriaje</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            ultimoTriaje.prioridadEfectiva === 'ROJO'
                              ? 'bg-red-100 text-red-800'
                              : ultimoTriaje.prioridadEfectiva === 'AMARILLO'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {ultimoTriaje.prioridadEfectiva}
                        </span>
                      </div>
                      <p className="text-slate-600 line-clamp-2">{ultimoTriaje.motivoConsulta}</p>
                      <p className="text-[10px] text-slate-400">Validación: {ultimoTriaje.estadoValidacion}</p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Sin solicitudes de teletriaje recientes.</p>
                  )}

                  <div className="rounded-lg bg-white p-2.5 border border-slate-200 text-xs">
                    <p className="flex items-center gap-1 font-bold text-slate-800">
                      <CalendarClock className="h-3.5 w-3.5 text-blue-600" /> Próximo turno
                    </p>
                    {proximoTurno ? (
                      <p className="mt-1 text-slate-600">
                        {proximoTurno.fecha} · {proximoTurno.hora?.slice(0, 5)} — {proximoTurno.motivo || 'Consulta'}
                      </p>
                    ) : (
                      <p className="mt-1 text-slate-500">Sin turnos próximos agendados.</p>
                    )}
                  </div>
                </div>

                {/* 4. Resumen Dental / Odontograma */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-800">
                    <Stethoscope className="h-4 w-4 text-indigo-600" />
                    Odontograma
                  </h4>
                  {odontograma ? (
                    <div className="space-y-2 text-xs">
                      <div className="rounded-lg bg-white p-2.5 border border-slate-200">
                        <p className="text-[11px] text-slate-500">Presupuesto registrado</p>
                        <p className="text-base font-extrabold text-indigo-900">
                          {new Intl.NumberFormat('es-AR', { style: 'currency', currency: odontograma.moneda || 'ARS' }).format(
                            odontograma.totalPresupuesto || 0,
                          )}
                        </p>
                      </div>
                      {odontograma.dientes && odontograma.dientes.length > 0 && (
                        <ul className="space-y-1 text-[11px] text-slate-600">
                          {odontograma.dientes.slice(0, 3).map((d, idx) => (
                            <li key={`${d.numero}-${idx}`} className="truncate">
                              • Pieza {d.numero}: {d.afeccion || d.tratamiento}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Abrí el odontograma para registrar piezas y presupuesto.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="border-t border-slate-100 px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/70">
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/pacientes/${pacienteId}/odontograma`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              <Stethoscope className="h-3.5 w-3.5" />
              Abrir Odontograma
            </Link>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenReceta()
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Pill className="h-3.5 w-3.5" />
              Emitir Receta
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenRadiografias()
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
            >
              <ScanEye className="h-3.5 w-3.5" />
              Radiografías / Comparador
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}

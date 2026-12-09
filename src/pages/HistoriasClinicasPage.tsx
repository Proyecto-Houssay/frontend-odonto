import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { jsPDF } from 'jspdf'
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit2,
  Eye,
  FileSignature,
  FileText,
  Pill,
  Plus,
  ScanEye,
  Search,
  Sparkles,
  Stethoscope,
  User,
  Users,
  X
} from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { apiRequest } from '../lib/api'
import { ConsentimientoModal } from '../components/clinical/ConsentimientoModal'
import { RadiografiasModal } from '../components/clinical/RadiografiasModal'
import { RecetaModal } from '../components/clinical/RecetaModal'
import { BriefingModal } from '../components/clinical/BriefingModal'

type Paciente = {
  id: number
  nombre: string
  apellido: string
  dni: string
  telefono?: string | null
  email?: string
  fechaNacimiento?: string
}

type HistoriaClinica = {
  id: number
  pacienteId: number
  fechaApertura: string
  observaciones?: string | null
}

type EstadoTratamiento = 'PENDIENTE' | 'EN_CURSO' | 'COMPLETADO' | 'CANCELADO'

type Diagnostico = {
  id: number
  fecha: string
  descripcion: string
  tratamientos?: Array<{ id: number; descripcion: string; fecha?: string; estado?: EstadoTratamiento | string }>
}

type HistoriaDetalle = HistoriaClinica & {
  diagnosticos?: Diagnostico[]
}

const ALERT_RULES: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Alergia', pattern: /alergi|penicilin|amoxicilin|l[áa]tex/i },
  { label: 'Anestesia', pattern: /anestesi/i },
  { label: 'Hipertensión', pattern: /hipertens|presi[óo]n alta/i },
  { label: 'Diabetes', pattern: /diabet|insulina|glucem/i },
  { label: 'Anticoagulado', pattern: /anticoagul|warfar|heparin|aspirina|sintrom/i },
  { label: 'Cardiopatía', pattern: /card[íi]ac|marcapas|soplo|arritm/i },
  { label: 'Asma / Respiratorio', pattern: /\basma\b|epoc/i },
  { label: 'Embarazo', pattern: /embaraz|gestaci[óo]n/i },
]

const QUICK_ALERT_CHIPS = [
  'Alergia a penicilina',
  'Alergia a anestesia local',
  'Hipertensión controlada',
  'Diabetes tipo 2',
  'Paciente anticoagulado',
  'Asma bronquial',
]

function extractMedicalAlerts(observaciones?: string | null): string[] {
  if (!observaciones || !observaciones.trim()) return []
  return ALERT_RULES.filter((rule) => rule.pattern.test(observaciones)).map((rule) => rule.label)
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    const parts = dateStr.split('-')
    if (parts.length === 3) {
      const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12)
      return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
    }
    return dateStr
  } catch {
    return dateStr
  }
}

function exportHistoriaPdf(historia: HistoriaClinica, paciente: Paciente | undefined, detalle: HistoriaDetalle | null) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const margin = 16
  let y = 18

  doc.setFillColor(29, 78, 216)
  doc.rect(0, 0, 210, 28, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('NovaDent · Historia Clínica Odontológica', margin, 13)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text(`Ficha #${historia.id} · Emitida el ${new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' }).format(new Date())}`, margin, 21)

  y = 38
  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Datos del paciente', margin, y)
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  const nombrePaciente = paciente ? `${paciente.nombre} ${paciente.apellido}` : `Paciente #${historia.pacienteId}`
  doc.text(`Nombre y apellido: ${nombrePaciente}`, margin, y)
  y += 5.5
  doc.text(`DNI: ${paciente?.dni || '-'}   ·   Teléfono: ${paciente?.telefono || '-'}   ·   Apertura: ${formatDate(historia.fechaApertura)}`, margin, y)
  y += 9

  const alerts = extractMedicalAlerts(historia.observaciones)
  if (alerts.length > 0) {
    doc.setFillColor(254, 226, 226)
    doc.roundedRect(margin, y - 4, 178, 10, 2, 2, 'F')
    doc.setTextColor(153, 27, 27)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.text(`ALERTAS MÉDICAS DETECTADAS: ${alerts.join(' · ')}`, margin + 3, y + 2)
    y += 12
  }

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('Antecedentes médicos y observaciones iniciales', margin, y)
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  const obsLines = doc.splitTextToSize(historia.observaciones || 'Sin observaciones registradas.', 178) as string[]
  doc.text(obsLines, margin, y)
  y += obsLines.length * 5 + 7

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  const diagnosticos = detalle?.diagnosticos || []
  doc.text(`Evoluciones, diagnósticos y tratamientos (${diagnosticos.length})`, margin, y)
  y += 7

  if (diagnosticos.length === 0) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(9.5)
    doc.text('No se registraron diagnósticos ni evoluciones en esta ficha.', margin, y)
  } else {
    for (const diag of diagnosticos) {
      if (y > 265) {
        doc.addPage()
        y = 20
      }
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.setTextColor(30, 58, 138)
      doc.text(`• Diagnóstico #${diag.id} (${formatDate(diag.fecha)})`, margin, y)
      y += 5
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(15, 23, 42)
      doc.setFontSize(9.5)
      const diagLines = doc.splitTextToSize(diag.descripcion, 172) as string[]
      doc.text(diagLines, margin + 4, y)
      y += diagLines.length * 4.8 + 2

      if (diag.tratamientos && diag.tratamientos.length > 0) {
        for (const trat of diag.tratamientos) {
          if (y > 272) {
            doc.addPage()
            y = 20
          }
          const tratLine = `   - Tratamiento [${trat.estado || 'EN_CURSO'}]: ${trat.descripcion}`
          const wrappedTrat = doc.splitTextToSize(tratLine, 168) as string[]
          doc.setFontSize(9)
          doc.setTextColor(51, 65, 85)
          doc.text(wrappedTrat, margin + 6, y)
          y += wrappedTrat.length * 4.5 + 1.5
        }
      }
      y += 3
    }
  }

  const safeLastName = (paciente?.apellido || `paciente_${historia.pacienteId}`).replace(/[^a-zA-Z0-9_-]/g, '_')
  doc.save(`NovaDent_Historia_Clinica_${safeLastName}_Ficha_${historia.id}.pdf`)
}

export const HistoriasClinicasPage = () => {
  const { session } = useAuth()
  const token = session?.token

  const [historias, setHistorias] = useState<HistoriaClinica[]>([])
  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [onlyAlerts, setOnlyAlerts] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Modal Crear / Editar Ficha
  const [showModal, setShowModal] = useState(false)
  const [editingHistoria, setEditingHistoria] = useState<HistoriaClinica | null>(null)
  const [formPacienteId, setFormPacienteId] = useState('')
  const [formFechaApertura, setFormFechaApertura] = useState(() => new Date().toISOString().slice(0, 10))
  const [formObservaciones, setFormObservaciones] = useState('')
  const [modalSaving, setModalSaving] = useState(false)
  const [modalError, setModalError] = useState('')

  // Modal Ver Detalle & Evoluciones
  const [selectedHistoria, setSelectedHistoria] = useState<HistoriaClinica | null>(null)
  const [historiaDetalle, setHistoriaDetalle] = useState<HistoriaDetalle | null>(null)
  const [loadingDetalle, setLoadingDetalle] = useState(false)
  const [nuevaEvolucion, setNuevaEvolucion] = useState('')
  const [nuevoTratamientoDesc, setNuevoTratamientoDesc] = useState('')
  const [nuevoTratamientoEstado, setNuevoTratamientoEstado] = useState<EstadoTratamiento>('EN_CURSO')
  const [savingEvolucion, setSavingEvolucion] = useState(false)
  const [evolucionError, setEvolucionError] = useState('')
  const [consentimientoHistoria, setConsentimientoHistoria] = useState<HistoriaClinica | null>(null)
  const [radiografiaHistoria, setRadiografiaHistoria] = useState<HistoriaClinica | null>(null)
  const [recetaHistoria, setRecetaHistoria] = useState<HistoriaClinica | null>(null)
  const [briefingHistoria, setBriefingHistoria] = useState<HistoriaClinica | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [histRes, pacRes] = await Promise.all([
        apiRequest<HistoriaClinica[]>('/historias-clinicas', { token }),
        apiRequest<Paciente[]>('/pacientes', { token }),
      ])
      setHistorias(Array.isArray(histRes) ? histRes : [])
      setPacientes(Array.isArray(pacRes) ? pacRes : [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las historias clínicas.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const pacienteMap = useMemo(() => {
    const map = new Map<number, Paciente>()
    for (const p of pacientes) {
      map.set(p.id, p)
    }
    return map
  }, [pacientes])

  const pacientesConFicha = useMemo(() => {
    return new Set(historias.map((h) => h.pacienteId))
  }, [historias])

  const historiasConAlertaCount = useMemo(
    () => historias.filter((h) => extractMedicalAlerts(h.observaciones).length > 0).length,
    [historias],
  )

  const filteredHistorias = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('es-AR')

    return historias.filter((h) => {
      if (onlyAlerts && extractMedicalAlerts(h.observaciones).length === 0) return false
      if (!query) return true
      const p = pacienteMap.get(h.pacienteId)
      const nombreCompleto = p ? `${p.nombre} ${p.apellido}`.toLocaleLowerCase('es-AR') : ''
      const dni = p ? p.dni.toLocaleLowerCase('es-AR') : ''
      const idMatch = String(h.id).includes(query)
      const obsMatch = (h.observaciones || '').toLocaleLowerCase('es-AR').includes(query)

      return nombreCompleto.includes(query) || dni.includes(query) || idMatch || obsMatch
    })
  }, [historias, pacienteMap, search, onlyAlerts])

  const appendAlertChip = (chip: string) => {
    setFormObservaciones((prev) => {
      const clean = prev.trim()
      if (clean.toLowerCase().includes(chip.toLowerCase())) return prev
      return clean ? `${clean}. ${chip}` : chip
    })
  }

  const openCreateModal = () => {
    setEditingHistoria(null)
    const primerDisponible = pacientes.find((p) => !pacientesConFicha.has(p.id))
    setFormPacienteId(primerDisponible ? String(primerDisponible.id) : '')
    setFormFechaApertura(new Date().toISOString().slice(0, 10))
    setFormObservaciones('')
    setModalError('')
    setShowModal(true)
  }

  const openEditModal = (h: HistoriaClinica) => {
    setEditingHistoria(h)
    setFormPacienteId(String(h.pacienteId))
    setFormFechaApertura(h.fechaApertura || new Date().toISOString().slice(0, 10))
    setFormObservaciones(h.observaciones || '')
    setModalError('')
    setShowModal(true)
  }

  const handleSaveFicha = async (e: FormEvent) => {
    e.preventDefault()
    setModalError('')

    if (!editingHistoria && !formPacienteId) {
      setModalError('Debe seleccionar un paciente.')
      return
    }
    if (!formFechaApertura) {
      setModalError('La fecha de apertura es obligatoria.')
      return
    }

    setModalSaving(true)
    try {
      if (editingHistoria) {
        await apiRequest<HistoriaClinica>(`/historias-clinicas/${editingHistoria.id}`, {
          method: 'PUT',
          token,
          body: {
            fechaApertura: formFechaApertura,
            observaciones: formObservaciones.trim() || undefined,
          },
        })
        setNotice(`Ficha #${editingHistoria.id} actualizada correctamente.`)
      } else {
        const created = await apiRequest<HistoriaClinica>('/historias-clinicas', {
          method: 'POST',
          token,
          body: {
            pacienteId: Number(formPacienteId),
            fechaApertura: formFechaApertura,
            observaciones: formObservaciones.trim() || undefined,
          },
        })
        const paciente = pacienteMap.get(Number(formPacienteId))
        const pacNombre = paciente ? `${paciente.nombre} ${paciente.apellido}` : 'paciente'
        setNotice(`Ficha clínica #${created.id} creada con éxito para ${pacNombre}.`)
      }
      setShowModal(false)
      await loadData()
    } catch (cause) {
      setModalError(cause instanceof Error ? cause.message : 'Error al guardar la historia clínica.')
    } finally {
      setModalSaving(false)
    }
  }

  const openDetalleModal = async (h: HistoriaClinica) => {
    setSelectedHistoria(h)
    setHistoriaDetalle(null)
    setLoadingDetalle(true)
    setNuevaEvolucion('')
    setNuevoTratamientoDesc('')
    setNuevoTratamientoEstado('EN_CURSO')
    setEvolucionError('')
    try {
      const detalle = await apiRequest<HistoriaDetalle>(`/historias-clinicas/${h.id}/detalle`, { token })
      setHistoriaDetalle(detalle)
    } catch {
      setHistoriaDetalle({ ...h, diagnosticos: [] })
    } finally {
      setLoadingDetalle(false)
    }
  }

  const handleAddEvolucion = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedHistoria || !nuevaEvolucion.trim()) return

    setSavingEvolucion(true)
    setEvolucionError('')
    const today = new Date().toISOString().slice(0, 10)
    const tratamientos = nuevoTratamientoDesc.trim()
      ? [{ descripcion: nuevoTratamientoDesc.trim(), fecha: today, estado: nuevoTratamientoEstado }]
      : []

    try {
      await apiRequest(`/historias-clinicas/${selectedHistoria.id}/diagnosticos`, {
        method: 'POST',
        token,
        body: {
          historiaClinicaId: selectedHistoria.id,
          fecha: today,
          descripcion: nuevaEvolucion.trim(),
          tratamientos,
        },
      })
      setNuevaEvolucion('')
      setNuevoTratamientoDesc('')
      setNuevoTratamientoEstado('EN_CURSO')
      const detalleActualizado = await apiRequest<HistoriaDetalle>(`/historias-clinicas/${selectedHistoria.id}/detalle`, { token })
      setHistoriaDetalle(detalleActualizado)
      setNotice(
        tratamientos.length > 0
          ? 'Evolución clínica y tratamiento asociado registrados correctamente.'
          : 'Evolución clínica registrada correctamente.',
      )
    } catch (cause) {
      setEvolucionError(cause instanceof Error ? cause.message : 'Error al registrar la evolución.')
    } finally {
      setSavingEvolucion(false)
    }
  }

  const selectedAlerts = selectedHistoria ? extractMedicalAlerts(selectedHistoria.observaciones) : []

  return (
    <div className="space-y-6">
      {/* Encabezado Principal en tarjeta clara con alto contraste */}
      <section className="rounded-2xl border border-white/70 bg-white/85 px-5 py-4 shadow-md shadow-blue-950/5 backdrop-blur-xl sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-amber-700">
              NovaDent · Legajo Clínico
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 flex items-center gap-2 sm:text-3xl">
              <ClipboardList className="w-7 h-7 text-amber-600" />
              Historias Clínicas
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Fichas odontológicas, alertas médicas críticas, evoluciones clínicas, tratamientos y exportación PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold px-4 py-2.5 rounded-xl shadow-xs transition-colors"
          >
            <Plus className="w-5 h-5" />
            Nueva Ficha
          </button>
        </div>
      </section>

      {/* Avisos globales */}
      {notice && (
        <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-700 hover:text-emerald-900">
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError('')} className="text-rose-700 hover:text-rose-900">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Tarjetas de Resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/90 rounded-2xl border border-white/70 p-4 shadow-sm backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Fichas Clínicas Activas</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{historias.length}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white/90 rounded-2xl border border-white/70 p-4 shadow-sm backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Pacientes Registrados</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{pacientes.length}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white/90 rounded-2xl border border-white/70 p-4 shadow-sm backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Con Alertas Médicas</p>
              <p className="text-2xl font-bold text-rose-700 mt-1">{historiasConAlertaCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white/90 rounded-2xl border border-white/70 p-4 shadow-sm backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Sin Ficha Inicial</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">
                {Math.max(0, pacientes.length - pacientesConFicha.size)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Barra de Búsqueda + Filtro de Alertas */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar historia por paciente, DNI, antecedente o N° de ficha..."
            className="w-full bg-white border border-slate-200 rounded-xl pl-11 pr-4 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
          />
        </div>
        <button
          type="button"
          onClick={() => setOnlyAlerts((prev) => !prev)}
          aria-pressed={onlyAlerts}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition ${
            onlyAlerts
              ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
              : 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          Solo con alertas médicas ({historiasConAlertaCount})
        </button>
      </div>

      {/* Listado de Historias Clínicas */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
          Cargando historias clínicas...
        </div>
      ) : filteredHistorias.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <ClipboardList className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-semibold text-slate-700">
            {search || onlyAlerts ? 'No se encontraron historias clínicas' : 'No hay fichas clínicas registradas aún'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-2">
            {search || onlyAlerts
              ? 'Intentá buscar con otros términos o limpiá el filtro de búsqueda.'
              : 'Comenzá agregando la primera ficha odontológica para asociar antecedentes y diagnósticos.'}
          </p>
          {!search && !onlyAlerts && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white font-medium px-4 py-2 rounded-xl text-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Crear primera ficha
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredHistorias.map((historia) => {
            const paciente = pacienteMap.get(historia.pacienteId)
            const alertas = extractMedicalAlerts(historia.observaciones)
            return (
              <div
                key={historia.id}
                className={`bg-white rounded-2xl border p-5 shadow-xs hover:shadow-sm transition-all flex flex-col justify-between ${
                  alertas.length > 0 ? 'border-rose-200 hover:border-rose-300' : 'border-slate-200 hover:border-amber-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1 text-xs font-bold bg-amber-100 text-amber-800 px-2.5 py-1 rounded-lg">
                      Ficha #{historia.id}
                    </span>
                    <span className="text-xs text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDate(historia.fechaApertura)}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-800">
                    {paciente ? `${paciente.nombre} ${paciente.apellido}` : `Paciente #${historia.pacienteId}`}
                  </h3>
                  {paciente && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      DNI: <span className="font-semibold text-slate-700">{paciente.dni}</span>
                      {paciente.telefono ? ` · Tel: ${paciente.telefono}` : ''}
                    </p>
                  )}

                  {alertas.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Alertas médicas críticas">
                      {alertas.map((alerta) => (
                        <span
                          key={alerta}
                          className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 border border-rose-200"
                        >
                          <AlertTriangle className="h-3 w-3" />
                          {alerta}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 pt-3 border-t border-slate-100">
                    <p className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1">
                      Antecedentes / Observaciones
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-3 italic">
                      {historia.observaciones || 'Sin observaciones registradas.'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void openDetalleModal(historia)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 px-3 py-1.5 rounded-lg transition-colors"
                        title="Ver evoluciones y diagnósticos"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Evoluciones
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(historia)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                        title="Editar ficha"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <Link
                      to={`/pacientes/${historia.pacienteId}/odontograma`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                      title="Abrir odontograma del paciente"
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      Odontograma
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBriefingHistoria(historia)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      Briefing 10s
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecetaHistoria(historia)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Pill className="w-3.5 h-3.5" />
                      Receta + QR
                    </button>
                    <button
                      type="button"
                      onClick={() => setRadiografiaHistoria(historia)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100"
                    >
                      <ScanEye className="w-3.5 h-3.5" />
                      Rx IA / Comparar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConsentimientoHistoria(historia)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                    >
                      <FileSignature className="w-3.5 h-3.5" />
                      Consentimiento
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal: Crear / Editar Ficha */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-amber-600" />
                {editingHistoria ? `Editar Ficha #${editingHistoria.id}` : 'Nueva Ficha Odontológica'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveFicha(e)} className="p-6 space-y-4">
              {modalError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label htmlFor="pacienteSelect" className="block text-xs font-semibold text-slate-700 mb-1">
                  Paciente *
                </label>
                {editingHistoria ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-semibold text-slate-800">
                    {pacienteMap.get(editingHistoria.pacienteId)?.nombre}{' '}
                    {pacienteMap.get(editingHistoria.pacienteId)?.apellido} (DNI:{' '}
                    {pacienteMap.get(editingHistoria.pacienteId)?.dni})
                  </div>
                ) : (
                  <select
                    id="pacienteSelect"
                    value={formPacienteId}
                    onChange={(e) => setFormPacienteId(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-amber-500"
                  >
                    <option value="">Seleccione un paciente...</option>
                    {pacientes.map((p) => {
                      const yaTiene = pacientesConFicha.has(p.id)
                      return (
                        <option key={p.id} value={p.id} disabled={yaTiene}>
                          {p.nombre} {p.apellido} - DNI: {p.dni} {yaTiene ? '(Ya tiene ficha)' : ''}
                        </option>
                      )
                    })}
                  </select>
                )}
                {!editingHistoria && pacientesConFicha.size >= pacientes.length && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Todos los pacientes registrados ya cuentan con una historia clínica. Podés agregar un nuevo paciente en la sección de Pacientes.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="fechaAperturaInput" className="block text-xs font-semibold text-slate-700 mb-1">
                  Fecha de Apertura *
                </label>
                <input
                  id="fechaAperturaInput"
                  type="date"
                  value={formFechaApertura}
                  onChange={(e) => setFormFechaApertura(e.target.value)}
                  required
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-amber-500"
                />
              </div>

              <div>
                <label htmlFor="observacionesInput" className="block text-xs font-semibold text-slate-700 mb-1">
                  Antecedentes Médicos / Observaciones Iniciales
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {QUICK_ALERT_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => appendAlertChip(chip)}
                      className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
                <textarea
                  id="observacionesInput"
                  rows={4}
                  value={formObservaciones}
                  onChange={(e) => setFormObservaciones(e.target.value)}
                  placeholder="Alergias a medicamentos, patologías previas, medicación habitual, motivo de apertura..."
                  maxLength={1000}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-amber-500"
                />
                <p className="text-[11px] text-slate-400 text-right mt-0.5">
                  {formObservaciones.length} / 1000 caracteres
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={modalSaving || (!editingHistoria && !formPacienteId)}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
                >
                  {modalSaving ? 'Guardando...' : editingHistoria ? 'Guardar Cambios' : 'Crear Ficha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Detalle de Historia y Evoluciones Clínicas */}
      {selectedHistoria && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header modal */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 shrink-0 gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-600" />
                  Evoluciones Clínicas · Ficha #{selectedHistoria.id}
                </h3>
                <p className="text-xs text-slate-500">
                  {pacienteMap.get(selectedHistoria.pacienteId)?.nombre}{' '}
                  {pacienteMap.get(selectedHistoria.pacienteId)?.apellido} · DNI:{' '}
                  {pacienteMap.get(selectedHistoria.pacienteId)?.dni}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRadiografiaHistoria(selectedHistoria)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                >
                  <ScanEye className="h-3.5 w-3.5" />
                  Radiografías IA
                </button>
                <button
                  type="button"
                  onClick={() => setConsentimientoHistoria(selectedHistoria)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <FileSignature className="h-3.5 w-3.5" />
                  Firmar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportHistoriaPdf(selectedHistoria, pacienteMap.get(selectedHistoria.pacienteId), historiaDetalle)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedHistoria(null)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Contenido scrolleable */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {selectedAlerts.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold uppercase tracking-wide">Alertas médicas críticas antes de intervenir</p>
                    <p className="mt-0.5 font-medium">{selectedAlerts.join(' · ')}</p>
                  </div>
                </div>
              )}

              {/* Tarjeta de Antecedentes */}
              <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-4">
                <p className="text-xs font-bold text-amber-900 uppercase tracking-wider mb-1">
                  Antecedentes y Observaciones de la Ficha
                </p>
                <p className="text-xs text-slate-700">
                  {selectedHistoria.observaciones || 'Sin antecedentes iniciales registrados.'}
                </p>
                <p className="text-[10px] text-amber-700 mt-2">
                  Fecha de apertura: {formatDate(selectedHistoria.fechaApertura)}
                </p>
              </div>

              {/* Formulario para agregar nueva evolución + tratamiento opcional */}
              <form onSubmit={(e) => void handleAddEvolucion(e)} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-amber-600" />
                  Registrar Nueva Evolución / Diagnóstico
                </p>
                {evolucionError && (
                  <p className="text-xs text-rose-600">{evolucionError}</p>
                )}
                <div>
                  <textarea
                    rows={3}
                    value={nuevaEvolucion}
                    onChange={(e) => setNuevaEvolucion(e.target.value)}
                    placeholder="Detalle de la sesión clínica, hallazgos, diagnóstico o procedimiento realizado..."
                    required
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800 focus:outline-hidden focus:border-amber-500"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <input
                    type="text"
                    value={nuevoTratamientoDesc}
                    onChange={(e) => setNuevoTratamientoDesc(e.target.value)}
                    placeholder="Tratamiento asociado opcional (ej. Obturación con resina pieza 16)"
                    aria-label="Tratamiento asociado opcional"
                    className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-hidden focus:border-amber-500"
                  />
                  <select
                    aria-label="Estado del tratamiento"
                    value={nuevoTratamientoEstado}
                    onChange={(e) => setNuevoTratamientoEstado(e.target.value as EstadoTratamiento)}
                    className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    <option value="EN_CURSO">En curso</option>
                    <option value="PENDIENTE">Pendiente</option>
                    <option value="COMPLETADO">Completado</option>
                  </select>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingEvolucion || !nuevaEvolucion.trim()}
                    className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
                  >
                    {savingEvolucion ? 'Registrando...' : 'Agregar Evolución'}
                  </button>
                </div>
              </form>

              {/* Lista de evoluciones */}
              <div>
                <h4 className="text-sm font-bold text-slate-800 mb-3">
                  Historial de Diagnósticos y Evoluciones ({historiaDetalle?.diagnosticos?.length || 0})
                </h4>

                {loadingDetalle ? (
                  <p className="text-xs text-slate-400 text-center py-4">Cargando evoluciones...</p>
                ) : !historiaDetalle?.diagnosticos || historiaDetalle.diagnosticos.length === 0 ? (
                  <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                    Aún no se han registrado diagnósticos ni evoluciones para esta historia clínica.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {historiaDetalle.diagnosticos.map((d) => (
                      <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                          <span className="font-semibold text-slate-700">Diagnóstico #{d.id}</span>
                          <span>{formatDate(d.fecha)}</span>
                        </div>
                        <p className="text-xs text-slate-800">{d.descripcion}</p>
                        {d.tratamientos && d.tratamientos.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-slate-100">
                            <p className="text-[10px] font-semibold text-slate-500 uppercase">Tratamientos:</p>
                            <ul className="space-y-1 text-xs text-slate-600 mt-1">
                              {d.tratamientos.map((t) => (
                                <li key={t.id} className="flex items-center justify-between gap-2">
                                  <span>• {t.descripcion}</span>
                                  {t.estado && (
                                    <span
                                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        t.estado === 'COMPLETADO'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : t.estado === 'EN_CURSO'
                                          ? 'bg-blue-100 text-blue-800'
                                          : 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      {t.estado}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer modal */}
            <div className="border-t border-slate-100 px-6 py-3 shrink-0 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedHistoria(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {consentimientoHistoria && (
        <ConsentimientoModal
          historiaId={consentimientoHistoria.id}
          pacienteId={consentimientoHistoria.pacienteId}
          paciente={pacienteMap.get(consentimientoHistoria.pacienteId)}
          observaciones={consentimientoHistoria.observaciones}
          onClose={() => setConsentimientoHistoria(null)}
          onSigned={(msg) => setNotice(msg)}
        />
      )}

      {radiografiaHistoria && (
        <RadiografiasModal
          historiaId={radiografiaHistoria.id}
          pacienteId={radiografiaHistoria.pacienteId}
          paciente={pacienteMap.get(radiografiaHistoria.pacienteId)}
          token={token}
          onClose={() => setRadiografiaHistoria(null)}
          onSavedToHistory={() => {
            if (selectedHistoria && selectedHistoria.id === radiografiaHistoria.id) {
              void openDetalleModal(selectedHistoria)
            }
          }}
        />
      )}

      {recetaHistoria && (
        <RecetaModal
          historiaId={recetaHistoria.id}
          pacienteId={recetaHistoria.pacienteId}
          paciente={pacienteMap.get(recetaHistoria.pacienteId)}
          observaciones={recetaHistoria.observaciones}
          token={token}
          onClose={() => setRecetaHistoria(null)}
          onSavedToHistory={() => {
            setNotice('Receta registrada en el historial clínico.')
            if (selectedHistoria && selectedHistoria.id === recetaHistoria.id) {
              void openDetalleModal(selectedHistoria)
            }
          }}
        />
      )}

      {briefingHistoria && (
        <BriefingModal
          historiaId={briefingHistoria.id}
          pacienteId={briefingHistoria.pacienteId}
          paciente={pacienteMap.get(briefingHistoria.pacienteId)}
          observaciones={briefingHistoria.observaciones}
          alertas={extractMedicalAlerts(briefingHistoria.observaciones)}
          token={token}
          onClose={() => setBriefingHistoria(null)}
          onOpenReceta={() => setRecetaHistoria(briefingHistoria)}
          onOpenRadiografias={() => setRadiografiaHistoria(briefingHistoria)}
        />
      )}
    </div>
  )
}

export default HistoriasClinicasPage

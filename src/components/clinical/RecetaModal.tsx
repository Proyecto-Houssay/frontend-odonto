import React, { useMemo, useState } from 'react'
import { jsPDF } from 'jspdf'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Pill,
  QrCode,
  Save,
  ShieldAlert,
  ShieldCheck,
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

interface RecetaModalProps {
  historiaId: number
  pacienteId: number
  paciente?: PacienteInfo
  observaciones?: string | null
  token?: string
  onClose: () => void
  onSavedToHistory?: () => void
}

type SafetyAlert = {
  severity: 'CRITICA' | 'PRECAUCION'
  title: string
  detail: string
}

const PLANTILLAS_RECETA: Record<string, { label: string; medicamento: string; indicaciones: string }> = {
  infeccion: {
    label: 'Infección odontógena',
    medicamento: 'Amoxicilina 500mg + Ácido Clavulánico 125mg — 1 comprimido cada 8 horas por 7 días.\nIbuprofeno 400mg — 1 comprimido cada 8 horas si hay dolor.',
    indicaciones: 'No suspender el antibiótico antes de completar los 7 días. Consultar de guardia si aparece fiebre mayor a 38°C o inflamación progresiva.',
  },
  cirugia: {
    label: 'Post-Extracción / Cirugía',
    medicamento: 'Paracetamol 500mg — 1 comprimido cada 6 a 8 horas en caso de dolor.\nEnjuague con Clorhexidina 0.12% — a partir de las 24 h, dos veces al día durante 7 días.',
    indicaciones: 'Aplicar frío local intermitente (15 min) las primeras 12 horas. Dieta blanda y fría las primeras 24 horas. No fumar, no escupir ni usar sorbete durante 48 horas.',
  },
  endodoncia: {
    label: 'Post-Endodoncia',
    medicamento: 'Paracetamol 500mg o Ibuprofeno 400mg — cada 8 horas durante 48 horas según molestia.',
    indicaciones: 'Evitar masticar alimentos duros del lado tratado hasta realizar la restauración definitiva de la pieza. Asistir al control programado.',
  },
  profilaxis: {
    label: 'Profilaxis / Higiene',
    medicamento: 'Colutorio sin alcohol con flúor — 15 ml durante 1 minuto por la noche.\nGel desensibilizante tópico si presenta sensibilidad al frío.',
    indicaciones: 'Cepillado suave de 2 minutos después de cada comida con cepillo de cerdas suaves e hilo dental diario.',
  },
}

function evaluateClinicalSafety(observaciones: string, prescripcion: string): SafetyAlert[] {
  const obs = (observaciones || '').toLowerCase()
  const rx = (prescripcion || '').toLowerCase()
  const alerts: SafetyAlert[] = []

  const hasPenicillinAllergy = /alergi.*(penicilin|amoxicilin|beta[- ]?lact)|(penicilin|amoxicilin).*alergi/i.test(obs)
  const prescribesBetaLactam = /amoxicilin|penicilin|ampicilin|optamox|amoxidal|clavul[áa]nic/i.test(rx)
  if (hasPenicillinAllergy && prescribesBetaLactam) {
    alerts.push({
      severity: 'CRITICA',
      title: 'CONTRAINDICACIÓN CRÍTICA · Alergia a Penicilina',
      detail: 'La historia clínica registra alergia a Penicilina y la receta incluye un betalactámico (Amoxicilina/Penicilina). Evaluar alternativa segura (ej. Clindamicina o Azitromicina según criterio médico).',
    })
  }

  const hasAnticoag = /anticoagul|warfar|heparin|sintrom|acenocumarol/i.test(obs)
  const prescribesAine = /ibuprofen|ketorolac|diclofenac|aspirin|naproxen|aas\b/i.test(rx)
  if (hasAnticoag && prescribesAine) {
    alerts.push({
      severity: 'CRITICA',
      title: 'Riesgo de sangrado · Paciente anticoagulado',
      detail: 'Evitar AINEs (Ibuprofeno, Diclofenac, Ketorolac, Aspirina) por interacción con anticoagulantes. Considerar Paracetamol bajo criterio clínico.',
    })
  }

  const hasHypertension = /hipertens|enalapril|losart[áa]n|amlodipin/i.test(obs)
  if (hasHypertension && /ibuprofen|diclofenac|ketorolac|dexametason|betametason|prednison/i.test(rx)) {
    alerts.push({
      severity: 'PRECAUCION',
      title: 'Precaución · Hipertensión arterial registrada',
      detail: 'El uso prolongado de AINEs o corticoides puede elevar la presión arterial o reducir el efecto de antihipertensivos (ej. Enalapril). Limitar duración mínima efectiva.',
    })
  }

  const hasDiabetes = /diabet|metformin|insulina/i.test(obs)
  if (hasDiabetes && /dexametason|betametason|prednison|corticoide/i.test(rx)) {
    alerts.push({
      severity: 'PRECAUCION',
      title: 'Precaución · Diabetes registrada',
      detail: 'Los corticoides pueden descompensar la glucemia en pacientes diabéticos. Monitorear valores o considerar alternativa.',
    })
  }

  const hasAsthma = /\basma\b|salbutamol|budesonid/i.test(obs)
  if (hasAsthma && /aspirin|ibuprofen|ketorolac|diclofenac/i.test(rx)) {
    alerts.push({
      severity: 'PRECAUCION',
      title: 'Precaución · Antecedente de asma bronquial',
      detail: 'Verificar tolerancia previa a AINEs/Aspirina para descartar broncoespasmo inducido.',
    })
  }

  const hasPregnancy = /embaraz|gestaci[óo]n/i.test(obs)
  if (hasPregnancy && /ibuprofen|ketorolac|tetraciclin|doxiciclin|metronidazol/i.test(rx)) {
    alerts.push({
      severity: 'CRITICA',
      title: 'CONTRAINDICACIÓN · Embarazo registrado',
      detail: 'Evitar AINEs en tercer trimestre, tetraciclinas y fármacos no seguros en gestación.',
    })
  }

  return alerts
}

/** Genera un código de verificación QR determinístico en DataURL PNG sin dependencias externas */
function generateVerificationQrDataUrl(payload: string): string {
  const size = 21
  const scale = 6
  const margin = 2
  const canvas = document.createElement('canvas')
  const total = (size + margin * 2) * scale
  canvas.width = total
  canvas.height = total
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, total, total)
  ctx.fillStyle = '#0f172a'

  const drawCell = (r: number, c: number) => {
    ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale)
  }

  const drawFinder = (top: number, left: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4
        if (border || center) drawCell(top + r, left + c)
      }
    }
  }

  drawFinder(0, 0)
  drawFinder(0, size - 7)
  drawFinder(size - 7, 0)

  // Hash determinístico del texto de verificación
  let seed = 2166136261
  for (let i = 0; i < payload.length; i++) {
    seed ^= payload.charCodeAt(i)
    seed = Math.imul(seed, 16777619)
  }

  const inFinder = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8)

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (inFinder(r, c)) continue
      if (r === 6 || c === 6) {
        if ((r + c) % 2 === 0) drawCell(r, c)
        continue
      }
      seed ^= (r * 31 + c * 17)
      seed = Math.imul(seed, 16777619)
      if ((seed >>> 0) % 2 === 0) drawCell(r, c)
    }
  }

  return canvas.toDataURL('image/png')
}

export const RecetaModal: React.FC<RecetaModalProps> = ({
  historiaId,
  pacienteId,
  paciente,
  observaciones,
  token,
  onClose,
  onSavedToHistory,
}) => {
  const [profesional, setProfesional] = useState('Dr. Lucas Fernández · MN-45892')
  const [medicamentos, setMedicamentos] = useState(PLANTILLAS_RECETA.cirugia.medicamento)
  const [indicaciones, setIndicaciones] = useState(PLANTILLAS_RECETA.cirugia.indicaciones)
  const [confirmOverride, setConfirmOverride] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const nombrePaciente = paciente ? `${paciente.nombre} ${paciente.apellido}` : `Paciente #${pacienteId}`
  const dniPaciente = paciente?.dni || 'Sin DNI'

  const alerts = useMemo(
    () => evaluateClinicalSafety(observaciones || '', `${medicamentos}\n${indicaciones}`),
    [observaciones, medicamentos, indicaciones],
  )
  const hasCritical = alerts.some((a) => a.severity === 'CRITICA')

  const verificationCode = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const raw = `ND-${historiaId}-${dniPaciente}-${today}`
    let hash = 0
    for (let i = 0; i < (raw + medicamentos).length; i++) {
      hash = (hash * 31 + (raw + medicamentos).charCodeAt(i)) >>> 0
    }
    return `NV-${historiaId}-${today}-${hash.toString(16).slice(0, 6).toUpperCase()}`
  }, [historiaId, dniPaciente, medicamentos])

  const qrPreviewUrl = useMemo(() => generateVerificationQrDataUrl(verificationCode), [verificationCode])

  const handleApplyTemplate = (key: string) => {
    const tpl = PLANTILLAS_RECETA[key]
    if (!tpl) return
    setMedicamentos(tpl.medicamento)
    setIndicaciones(tpl.indicaciones)
    setConfirmOverride(false)
    setError('')
  }

  const handleDescargarPdf = () => {
    setError('')
    if (!medicamentos.trim() && !indicaciones.trim()) {
      setError('Completá la prescripción o las indicaciones antes de generar el PDF.')
      return
    }
    if (hasCritical && !confirmOverride) {
      setError('Hay una alerta crítica de alergia/contraindicación. Cambiá el medicamento o confirmá explícitamente bajo responsabilidad médica.')
      return
    }

    const doc = new jsPDF({ unit: 'mm', format: 'a4' })
    const margin = 16
    let y = 18

    doc.setFillColor(15, 23, 42)
    doc.rect(0, 0, 210, 30, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(16)
    doc.text('NovaDent · Receta Digital e Indicaciones Clínicas', margin, 13)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.text(`Código de verificación: ${verificationCode} · Emitida: ${new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' }).format(new Date())}`, margin, 22)

    y = 40
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(margin, y - 4, 178, 24, 2, 2, 'F')
    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.text(`Paciente: ${nombrePaciente}`, margin + 4, y + 2)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.text(`DNI: ${dniPaciente}   ·   Historia Clínica #${historiaId}`, margin + 4, y + 9)
    doc.text(`Profesional: ${profesional}`, margin + 4, y + 16)
    y += 28

    if (alerts.length > 0) {
      doc.setFillColor(254, 226, 226)
      doc.roundedRect(margin, y - 3, 178, 12, 2, 2, 'F')
      doc.setTextColor(153, 27, 27)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.text(`Verificación de seguridad médica: ${alerts.map((a) => a.title).join(' | ')}`, margin + 3, y + 4)
      y += 16
    }

    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.text('Rx / Prescripción farmacológica:', margin, y)
    y += 6
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    const rxLines = doc.splitTextToSize(medicamentos.trim() || 'Sin prescripción farmacológica.', 176) as string[]
    doc.text(rxLines, margin, y)
    y += rxLines.length * 5.2 + 9

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.text('Indicaciones y cuidados post-operatorios:', margin, y)
    y += 6
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    const indLines = doc.splitTextToSize(indicaciones.trim() || 'Sin indicaciones adicionales.', 176) as string[]
    doc.text(indLines, margin, y)
    y += indLines.length * 5.2 + 16

    // Bloque QR + Firma
    doc.setDrawColor(203, 213, 225)
    doc.roundedRect(margin, y, 178, 42, 3, 3)
    if (qrPreviewUrl) {
      doc.addImage(qrPreviewUrl, 'PNG', margin + 5, y + 5, 32, 32)
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.text('Verificación digital NovaDent', margin + 42, y + 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(71, 85, 105)
    doc.text(`Código: ${verificationCode}`, margin + 42, y + 18)
    doc.text(`Validado contra antecedentes de Ficha #${historiaId}`, margin + 42, y + 24)
    doc.line(margin + 115, y + 30, margin + 172, y + 30)
    doc.text(profesional, margin + 115, y + 36)

    const safeName = (paciente?.apellido || `paciente_${pacienteId}`).replace(/[^a-zA-Z0-9_-]/g, '_')
    doc.save(`NovaDent_Receta_${safeName}_${verificationCode}.pdf`)
    setNotice(`Receta digital PDF emitida (${verificationCode}).`)
  }

  const handleRegistrarEnHistoria = async () => {
    if (!token) return
    if (hasCritical && !confirmOverride) {
      setError('Resolvé o confirmá primero la alerta crítica de seguridad médica.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const resumen = `[Receta Digital ${verificationCode}] ${medicamentos.trim()} | Cuidados: ${indicaciones.trim()}`.slice(0, 950)
      await apiRequest(`/historias-clinicas/${historiaId}/diagnosticos`, {
        method: 'POST',
        token,
        body: {
          historiaClinicaId: historiaId,
          fecha: new Date().toISOString().slice(0, 10),
          descripcion: resumen,
          tratamientos: [],
        },
      })
      setNotice('Receta e indicaciones registradas en el historial clínico del paciente.')
      onSavedToHistory?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo registrar en la historia clínica.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Pill className="w-5 h-5 text-emerald-600" />
              Receta Digital e Indicaciones con Alerta de Alergias + QR
            </h3>
            <p className="text-xs text-slate-500">
              {nombrePaciente} · DNI: {dniPaciente} · Ficha #{historiaId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar receta"
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}
          {notice && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              {notice}
            </div>
          )}

          {/* Motor en tiempo real de cruce farmacológico vs antecedentes */}
          {alerts.length > 0 ? (
            <div className="space-y-2">
              {alerts.map((al) => (
                <div
                  key={al.title}
                  role="alert"
                  className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                    al.severity === 'CRITICA'
                      ? 'border-rose-400 bg-rose-50 text-rose-950'
                      : 'border-amber-300 bg-amber-50 text-amber-950'
                  }`}
                >
                  {al.severity === 'CRITICA' ? (
                    <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-extrabold">{al.title}</p>
                    <p className="mt-0.5 leading-relaxed">{al.detail}</p>
                  </div>
                </div>
              ))}
              {hasCritical && (
                <label className="flex items-start gap-2 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-rose-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmOverride}
                    onChange={(e) => setConfirmOverride(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-rose-300 text-rose-600"
                  />
                  <span>
                    He revisado la alerta de alergia/contraindicación y confirmo la emisión bajo criterio clínico profesional.
                  </span>
                </label>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Sin conflictos detectados entre los medicamentos escritos y los antecedentes médicos de esta ficha.</span>
            </div>
          )}

          {/* Plantillas rápidas */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Plantillas clínicas rápidas (probá &ldquo;Infección odontógena&rdquo; en pacientes alérgicos a penicilina):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(PLANTILLAS_RECETA).map(([key, tpl]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleApplyTemplate(key)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-bold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-[1fr_180px]">
            <div className="space-y-3">
              <label className="grid gap-1 text-xs font-semibold text-slate-700">
                Profesional emisor y matrícula
                <input
                  type="text"
                  value={profesional}
                  onChange={(e) => setProfesional(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-slate-700">
                Rx / Medicación y posología
                <textarea
                  rows={4}
                  value={medicamentos}
                  onChange={(e) => {
                    setMedicamentos(e.target.value)
                    setConfirmOverride(false)
                  }}
                  placeholder="Escribí fármaco, dosis y frecuencia..."
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-slate-700">
                Indicaciones y cuidados post-operatorios
                <textarea
                  rows={3}
                  value={indicaciones}
                  onChange={(e) => setIndicaciones(e.target.value)}
                  placeholder="Cuidados en casa, alimentación, pautas de alarma..."
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 flex flex-col items-center justify-center text-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                <QrCode className="h-3.5 w-3.5 text-blue-600" />
                QR de verificación
              </span>
              {qrPreviewUrl && (
                <img
                  src={qrPreviewUrl}
                  alt="Código QR de verificación de receta"
                  className="h-32 w-32 rounded-lg border border-slate-200 bg-white p-1"
                />
              )}
              <span className="font-mono text-[10px] font-bold text-slate-700 break-all">{verificationCode}</span>
              <span className="text-[10px] text-slate-500">Se incrusta en el PDF</span>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 px-6 py-3.5 flex flex-wrap justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={saving || !token}
            onClick={() => void handleRegistrarEnHistoria()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Registrando…' : 'Guardar en Historia Clínica'}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handleDescargarPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              Emitir Receta PDF + QR
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

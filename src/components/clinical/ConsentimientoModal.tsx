import React, { useRef, useState } from 'react'
import SignatureCanvas from 'react-signature-canvas'
import { jsPDF } from 'jspdf'
import { CheckCircle2, Download, Eraser, FileSignature, X } from 'lucide-react'

type PacienteInfo = {
  id: number
  nombre: string
  apellido: string
  dni: string
  telefono?: string | null
}

interface ConsentimientoModalProps {
  historiaId: number
  paciente?: PacienteInfo
  pacienteId: number
  observaciones?: string | null
  onClose: () => void
  onSigned?: (summary: string) => void
}

const PLANTILLAS: Record<string, { titulo: string; texto: string }> = {
  teleconsulta: {
    titulo: 'Consentimiento Informado para Teleconsulta y Teletriaje Odontológico',
    texto:
      'Autorizo al equipo profesional de NovaDent a realizar orientación clínica remota, evaluación preliminar por teletriaje y registro de datos en mi historia clínica digital. Comprendo que la teleconsulta no reemplaza el examen presencial ni los estudios radiográficos cuando el profesional indique concurrencia al consultorio.',
  },
  operatoria: {
    titulo: 'Consentimiento Informado para Operatoria y Restauración Dental',
    texto:
      'He sido informado/a sobre el diagnóstico, el procedimiento restaurador propuesto, la eventual aplicación de anestesia local, las alternativas terapéuticas y los posibles efectos transitorios (sensibilidad postoperatoria o ajuste oclusal). Autorizo al odontólogo tratante a realizar la intervención.',
  },
  endodoncia: {
    titulo: 'Consentimiento Informado para Endodoncia (Tratamiento de Conducto)',
    texto:
      'Comprendo la naturaleza del tratamiento endodóntico destinado a conservar la pieza dentaria afectada, incluyendo radiografías de control, instrumentación de conductos y posterior restauración definitiva. He recibido explicación sobre beneficios, pronóstico y cuidados posteriores.',
  },
  cirugia: {
    titulo: 'Consentimiento Informado para Cirugía Oral / Exodoncia',
    texto:
      'Autorizo la realización del procedimiento quirúrgico odontológico indicado, habiendo informado mis antecedentes médicos, alergias y medicación habitual. Comprendo las indicaciones postoperatorias, el manejo del dolor/inflamación y las pautas de alarma ante las cuales debo consultar de inmediato.',
  },
  ortodoncia: {
    titulo: 'Consentimiento Informado para Tratamiento de Ortodoncia',
    texto:
      'Acepto iniciar el tratamiento ortodóncico propuesto, comprometiéndome a asistir a los controles periódicos, mantener la higiene oral recomendada y utilizar los elementos de contención indicados al finalizar la fase activa.',
  },
}

export const ConsentimientoModal: React.FC<ConsentimientoModalProps> = ({
  historiaId,
  paciente,
  pacienteId,
  observaciones,
  onClose,
  onSigned,
}) => {
  const sigRef = useRef<SignatureCanvas | null>(null)
  const [tipo, setTipo] = useState<string>('teleconsulta')
  const [texto, setTexto] = useState<string>(PLANTILLAS.teleconsulta.texto)
  const [profesional, setProfesional] = useState<string>('Equipo Clínico NovaDent')
  const [aceptado, setAceptado] = useState<boolean>(false)
  const [error, setError] = useState<string>('')
  const [generated, setGenerated] = useState<boolean>(false)

  const nombrePaciente = paciente ? `${paciente.nombre} ${paciente.apellido}` : `Paciente #${pacienteId}`
  const dniPaciente = paciente?.dni || 'Sin DNI'

  const handleSelectTipo = (nextTipo: string) => {
    setTipo(nextTipo)
    if (PLANTILLAS[nextTipo]) {
      setTexto(PLANTILLAS[nextTipo].texto)
    }
  }

  const handleClear = () => {
    sigRef.current?.clear()
    setError('')
  }

  const handleDescargarPdf = () => {
    setError('')
    if (!aceptado) {
      setError('Marcá la casilla de aceptación del paciente antes de emitir el PDF.')
      return
    }
    if (!sigRef.current || sigRef.current.isEmpty()) {
      setError('El paciente debe trazar su firma digital en el recuadro antes de descargar el documento.')
      return
    }

    const firmaDataUrl = sigRef.current.toDataURL('image/png')
    const doc = new jsPDF({ unit: 'mm', format: 'a4' })
    const margin = 18
    let y = 20

    doc.setFillColor(29, 78, 216)
    doc.rect(0, 0, 210, 28, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(15)
    doc.text('NovaDent · Consentimiento Informado Digital', margin, 13)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.text(
      `Historia Clínica #${historiaId} · Emitido el ${new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeStyle: 'short' }).format(new Date())}`,
      margin,
      21,
    )

    y = 40
    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    const titulo = PLANTILLAS[tipo]?.titulo || 'Consentimiento Informado Odontológico'
    const tituloWrapped = doc.splitTextToSize(titulo, 174) as string[]
    doc.text(tituloWrapped, margin, y)
    y += tituloWrapped.length * 6 + 6

    doc.setFillColor(248, 250, 252)
    doc.roundedRect(margin, y - 5, 174, 24, 2, 2, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.text(`Paciente: ${nombrePaciente}`, margin + 4, y + 1)
    doc.setFont('helvetica', 'normal')
    doc.text(`DNI: ${dniPaciente}   ·   Teléfono: ${paciente?.telefono || '-'}`, margin + 4, y + 8)
    doc.text(`Profesional responsable: ${profesional || 'Equipo Clínico NovaDent'}`, margin + 4, y + 15)
    y += 28

    if (observaciones && observaciones.trim()) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text('Antecedentes declarados en Historia Clínica:', margin, y)
      y += 5.5
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9.5)
      const obsLines = doc.splitTextToSize(observaciones.trim(), 174) as string[]
      doc.text(obsLines, margin, y)
      y += obsLines.length * 4.8 + 7
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.text('Declaración de consentimiento:', margin, y)
    y += 6
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    const bodyLines = doc.splitTextToSize(texto.trim(), 174) as string[]
    doc.text(bodyLines, margin, y)
    y += bodyLines.length * 5.2 + 12

    doc.setDrawColor(203, 213, 225)
    doc.roundedRect(margin, y, 174, 52, 3, 3)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(71, 85, 105)
    doc.text('Firma digital del paciente / representante:', margin + 4, y + 7)
    doc.addImage(firmaDataUrl, 'PNG', margin + 12, y + 10, 95, 28)
    doc.setDrawColor(148, 163, 184)
    doc.line(margin + 10, y + 41, margin + 115, y + 41)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.text(`${nombrePaciente} · DNI ${dniPaciente}`, margin + 10, y + 47)

    const safeName = (paciente?.apellido || `paciente_${pacienteId}`).replace(/[^a-zA-Z0-9_-]/g, '_')
    doc.save(`NovaDent_Consentimiento_${safeName}_Ficha_${historiaId}.pdf`)
    setGenerated(true)
    onSigned?.(`Consentimiento informado firmado y descargado en PDF para ${nombrePaciente}.`)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileSignature className="w-5 h-5 text-blue-600" />
              Consentimiento Informado con Firma Digital
            </h3>
            <p className="text-xs text-slate-500">
              {nombrePaciente} · DNI: {dniPaciente} · Ficha #{historiaId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar consentimiento"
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
          {generated && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              PDF firmado generado y descargado correctamente.
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              Tipo de procedimiento
              <select
                value={tipo}
                onChange={(e) => handleSelectTipo(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              >
                <option value="teleconsulta">Teleconsulta y Teletriaje</option>
                <option value="operatoria">Operatoria / Restauración dental</option>
                <option value="endodoncia">Endodoncia (Conducto)</option>
                <option value="cirugia">Cirugía Oral / Exodoncia</option>
                <option value="ortodoncia">Tratamiento de Ortodoncia</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              Profesional responsable
              <input
                type="text"
                value={profesional}
                onChange={(e) => setProfesional(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              />
            </label>
          </div>

          <label className="grid gap-1 text-xs font-semibold text-slate-700">
            Cláusula de consentimiento (editable)
            <textarea
              rows={4}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-800 leading-relaxed"
            />
          </label>

          <label className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={aceptado}
              onChange={(e) => setAceptado(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <span>
              Confirmo que <strong>{nombrePaciente}</strong> ha leído y comprendido los alcances, riesgos y cuidados del procedimiento indicado.
            </span>
          </label>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Firma digital del paciente (mouse o pantalla táctil)</span>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
              >
                <Eraser className="h-3.5 w-3.5" />
                Limpiar firma
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white">
              <SignatureCanvas
                ref={sigRef}
                penColor="#0f172a"
                canvasProps={{
                  className: 'w-full h-40 cursor-crosshair',
                  'aria-label': 'Recuadro de firma digital',
                }}
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              La firma se incrusta directamente como imagen PNG dentro del documento PDF emitido.
            </p>
          </div>
        </div>

        <div className="border-t border-slate-100 px-6 py-3.5 flex justify-end gap-2 shrink-0">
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700"
          >
            <Download className="h-4 w-4" />
            Descargar PDF Firmado
          </button>
        </div>
      </div>
    </div>
  )
}

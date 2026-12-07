import React, { useEffect, useState } from 'react'
import { CheckCircle2, ImagePlus, LoaderCircle, Save, ScanEye, Sparkles, X } from 'lucide-react'
import { apiRequest } from '../../lib/api'

type PacienteInfo = {
  id: number
  nombre: string
  apellido: string
  dni: string
}

type PriceEstimate = {
  categoria?: string
  descripcion?: string
  importe?: number
  moneda?: string
}

type RadiografiaAnalysis = {
  diagnosticoSugerido: string
  modeloUtilizado: string
  fechaAnalisis: string
  etapaDentariaVisible?: string
  estimacionesPrecio?: PriceEstimate[]
  aclaracionPrecio?: string
}

type StoredStudy = {
  id: number
  tipoImagen?: string
  resumenGeneral?: string
  fechaAnalisis?: string
  nivelUrgencia?: string
}

interface RadiografiasModalProps {
  historiaId: number
  paciente?: PacienteInfo
  pacienteId: number
  token?: string
  onClose: () => void
  onSavedToHistory?: () => void
}

export const RadiografiasModal: React.FC<RadiografiasModalProps> = ({
  historiaId,
  paciente,
  pacienteId,
  token,
  onClose,
  onSavedToHistory,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>('')
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [analysis, setAnalysis] = useState<RadiografiaAnalysis | null>(null)
  const [studies, setStudies] = useState<StoredStudy[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const nombrePaciente = paciente ? `${paciente.nombre} ${paciente.apellido}` : `Paciente #${pacienteId}`

  useEffect(() => {
    if (!token) return
    let alive = true
    apiRequest<StoredStudy[]>(`/ia/diagnostico-imagen/paciente/${pacienteId}`, { token })
      .then((res) => {
        if (alive && Array.isArray(res)) setStudies(res)
      })
      .catch(() => {
        if (alive) setStudies([])
      })
    return () => {
      alive = false
    }
  }, [pacienteId, token])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null
    setError('')
    setNotice('')
    setAnalysis(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setSelectedFile(file)
    if (file) {
      setPreviewUrl(URL.createObjectURL(file))
    } else {
      setPreviewUrl('')
    }
  }

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError('Seleccioná una radiografía o fotografía dental (JPG, PNG o WebP).')
      return
    }
    setAnalyzing(true)
    setError('')
    setNotice('')
    try {
      const formData = new FormData()
      formData.append('file', selectedFile)
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (token) headers.Authorization = `Bearer ${token.replace(/^Bearer\s+/i, '')}`

      const response = await fetch('/api/ai/analizar', {
        method: 'POST',
        headers,
        body: formData,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        const msg = payload?.message || payload?.mensaje || `No se pudo analizar la imagen (HTTP ${response.status}).`
        throw new Error(msg)
      }
      setAnalysis(payload as RadiografiaAnalysis)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error al analizar la radiografía.')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleGuardarEnHistoria = async () => {
    if (!analysis || !token) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const fileLabel = selectedFile?.name || 'imagen_clinica'
      const firstLines = analysis.diagnosticoSugerido
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 5)
        .join(' ')
      const descripcion = `[Estudio de imagen: ${fileLabel} · Etapa visible: ${analysis.etapaDentariaVisible || 'NO_DETERMINABLE'}] ${firstLines}`.slice(0, 950)

      await apiRequest(`/historias-clinicas/${historiaId}/diagnosticos`, {
        method: 'POST',
        token,
        body: {
          historiaClinicaId: historiaId,
          fecha: new Date().toISOString().slice(0, 10),
          descripcion,
          tratamientos: [],
        },
      })
      setNotice('Informe orientativo del estudio radiográfico guardado en la Historia Clínica.')
      onSavedToHistory?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el hallazgo en la historia clínica.')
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
              <ScanEye className="w-5 h-5 text-indigo-600" />
              Radiografías e Imágenes Clínicas (IA Dra. Ziegler)
            </h3>
            <p className="text-xs text-slate-500">
              {nombrePaciente} · Ficha #{historiaId} · Orientación visual asistida (siempre validada por el odontólogo)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar radiografías"
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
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

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-800">Cargar radiografía o foto dental</p>
                <p className="mt-1 text-xs text-slate-600">
                  Subí una panorámica, periapical o foto intraoral en JPG, PNG o WebP para obtener lectura asistida.
                </p>
                <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-indigo-300 bg-white px-4 py-3 text-xs font-bold text-indigo-700 hover:bg-indigo-50">
                  <ImagePlus className="h-4 w-4" />
                  <span>{selectedFile ? selectedFile.name : 'Elegir archivo de imagen…'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={!selectedFile || analyzing}
                onClick={() => void handleAnalyze()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {analyzing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {analyzing ? 'Analizando imagen…' : 'Analizar con Dra. Ziegler IA'}
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-950/95 p-3 flex items-center justify-center min-h-48 overflow-hidden">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Vista previa de radiografía dental"
                  className="max-h-56 w-auto rounded-lg object-contain"
                />
              ) : (
                <div className="text-center text-slate-400">
                  <ScanEye className="mx-auto h-8 w-8 opacity-60" />
                  <p className="mt-2 text-xs">Vista previa del estudio radiográfico</p>
                </div>
              )}
            </div>
          </div>

          {analysis && (
            <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-2.5">
                <div>
                  <p className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-indigo-600" />
                    Lectura orientativa · {analysis.modeloUtilizado}
                  </p>
                  {analysis.etapaDentariaVisible && (
                    <span className="mt-1 inline-block rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                      Etapa dentaria visible: {analysis.etapaDentariaVisible}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleGuardarEnHistoria()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Guardando…' : 'Guardar en Historia Clínica'}
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800">
                {analysis.diagnosticoSugerido}
              </pre>
              {analysis.aclaracionPrecio && (
                <p className="rounded-xl bg-white/80 p-3 text-[11px] text-slate-600 border border-indigo-100">
                  {analysis.aclaracionPrecio}
                </p>
              )}
            </section>
          )}

          {studies.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Estudios registrados previamente ({studies.length})
              </h4>
              <div className="space-y-2">
                {studies.map((study) => (
                  <div key={study.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">Estudio #{study.id} · {study.tipoImagen || 'Imagen dental'}</span>
                      {study.nivelUrgencia && (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                          {study.nivelUrgencia}
                        </span>
                      )}
                    </div>
                    {study.resumenGeneral && <p className="mt-1 text-slate-600">{study.resumenGeneral}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="border-t border-slate-100 px-6 py-3 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}

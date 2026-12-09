import React, { useEffect, useState } from 'react'
import { jsPDF } from 'jspdf'
import {
  CheckCircle2,
  Columns2,
  Download,
  ImagePlus,
  LoaderCircle,
  Save,
  ScanEye,
  Sparkles,
  X,
} from 'lucide-react'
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
  initialTab?: 'ia' | 'comparador'
  onClose: () => void
  onSavedToHistory?: () => void
}

/** Genera imágenes radiográficas esquemáticas Antes/Después de ejemplo para probar el slider al instante */
function buildSampleComparisonPair(): { before: string; after: string } {
  const renderSample = (variant: 'before' | 'after') => {
    const canvas = document.createElement('canvas')
    canvas.width = 760
    canvas.height = 420
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''

    const grad = ctx.createLinearGradient(0, 0, 760, 420)
    grad.addColorStop(0, variant === 'before' ? '#0f172a' : '#081b2d')
    grad.addColorStop(1, variant === 'before' ? '#1e293b' : '#13314d')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 760, 420)

    // Arco alveolar esquemático en escala radiográfica
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)'
    ctx.lineWidth = 22
    ctx.beginPath()
    ctx.arc(380, 320, 230, Math.PI * 1.15, Math.PI * 1.85)
    ctx.stroke()

    const toothCount = 10
    for (let i = 0; i < toothCount; i++) {
      const t = i / (toothCount - 1)
      const x = 155 + t * 450
      const archOffset = Math.pow((t - 0.5) * 2, 2) * 55
      const tilt = variant === 'before' && (i === 3 || i === 4 || i === 5) ? (i - 4) * 0.22 : 0
      const y = 170 + archOffset + (variant === 'before' && i === 4 ? 14 : 0)

      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(tilt)

      // Raíz
      ctx.fillStyle = 'rgba(203, 213, 225, 0.45)'
      ctx.beginPath()
      ctx.moveTo(-12, 10)
      ctx.lineTo(0, -58)
      ctx.lineTo(12, 10)
      ctx.closePath()
      ctx.fill()

      // Corona
      ctx.fillStyle = variant === 'before' && i === 2 ? 'rgba(226, 232, 240, 0.8)' : 'rgba(241, 245, 249, 0.92)'
      ctx.beginPath()
      ctx.roundRect(-17, 5, 34, 48, 9)
      ctx.fill()

      // Lesión radiolúcida en "Antes" vs restauración radiopaca limpia en "Después"
      if (i === 2) {
        if (variant === 'before') {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'
          ctx.beginPath()
          ctx.arc(4, 24, 9, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#ef4444'
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.arc(4, 24, 15, 0, Math.PI * 2)
          ctx.stroke()
        } else {
          ctx.fillStyle = '#38bdf8'
          ctx.beginPath()
          ctx.arc(4, 24, 8, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#22c55e'
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.arc(4, 24, 15, 0, Math.PI * 2)
          ctx.stroke()
        }
      }

      ctx.restore()
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText(
      variant === 'before'
        ? 'ANTES · Lesión cariosa pieza 16 y apiñamiento anterior'
        : 'DESPUÉS · Restauración estética + alineación corregida',
      24,
      386,
    )

    return canvas.toDataURL('image/png')
  }

  return { before: renderSample('before'), after: renderSample('after') }
}

export const RadiografiasModal: React.FC<RadiografiasModalProps> = ({
  historiaId,
  paciente,
  pacienteId,
  token,
  initialTab = 'ia',
  onClose,
  onSavedToHistory,
}) => {
  const [activeTab, setActiveTab] = useState<'ia' | 'comparador'>(initialTab)

  // Estado Análisis IA
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>('')
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [analysis, setAnalysis] = useState<RadiografiaAnalysis | null>(null)
  const [studies, setStudies] = useState<StoredStudy[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Estado Comparador Antes / Después
  const [beforeImg, setBeforeImg] = useState<string>('')
  const [afterImg, setAfterImg] = useState<string>('')
  const [beforeLabel, setBeforeLabel] = useState('Antes · Inicio de tratamiento')
  const [afterLabel, setAfterLabel] = useState('Después · Control actual')
  const [sliderPos, setSliderPos] = useState<number>(50)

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

  const readFileAsDataUrl = (file: File, setter: (val: string) => void) => {
    const reader = new FileReader()
    reader.onload = () => setter(String(reader.result || ''))
    reader.readAsDataURL(file)
  }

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

  const handleLoadSampleComparison = () => {
    const pair = buildSampleComparisonPair()
    setBeforeImg(pair.before)
    setAfterImg(pair.after)
    setSliderPos(50)
    setNotice('Ejemplo comparativo cargado. Deslizá la barra central para ver el antes y después.')
  }

  const handleExportComparativaPdf = () => {
    if (!beforeImg || !afterImg) return
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
    doc.setFillColor(15, 23, 42)
    doc.rect(0, 0, 297, 24, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.text(`NovaDent · Comparativa Clínica Antes y Después — ${nombrePaciente}`, 14, 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(`Ficha #${historiaId} · ${new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' }).format(new Date())}`, 14, 20)

    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.text(beforeLabel, 14, 36)
    doc.text(afterLabel, 155, 36)

    const fmtBefore = beforeImg.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG'
    const fmtAfter = afterImg.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG'
    doc.addImage(beforeImg, fmtBefore, 14, 42, 130, 82)
    doc.addImage(afterImg, fmtAfter, 155, 42, 130, 82)

    const safeName = (paciente?.apellido || `paciente_${pacienteId}`).replace(/[^a-zA-Z0-9_-]/g, '_')
    doc.save(`NovaDent_Comparativa_${safeName}_Ficha_${historiaId}.pdf`)
    setNotice('Comparativa visual Antes / Después descargada en PDF.')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <ScanEye className="w-5 h-5 text-indigo-600" />
              Radiografías IA &amp; Comparador Antes / Después
            </h3>
            <p className="text-xs text-slate-500">
              {nombrePaciente} · Ficha #{historiaId}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('ia')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === 'ia' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Análisis IA
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('comparador')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === 'comparador' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                Comparador Antes/Después
              </button>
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

          {activeTab === 'ia' ? (
            <>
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
            </>
          ) : (
            /* TAB 2: COMPARADOR INTERACTIVO ANTES / DESPUÉS */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
                <p className="text-xs text-slate-700">
                  Cargá dos radiografías o fotos intraorales para comparar visualmente la evolución del tratamiento con el deslizador.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSampleComparison}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Cargar ejemplo comparativo
                  </button>
                  {beforeImg && afterImg && (
                    <button
                      type="button"
                      onClick={handleExportComparativaPdf}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exportar PDF
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <input
                    type="text"
                    value={beforeLabel}
                    onChange={(e) => setBeforeLabel(e.target.value)}
                    aria-label="Etiqueta imagen Antes"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
                  />
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-400">
                    <ImagePlus className="h-4 w-4 text-indigo-600" />
                    {beforeImg ? 'Cambiar imagen ANTES' : 'Subir imagen ANTES'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) readFileAsDataUrl(f, setBeforeImg)
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <input
                    type="text"
                    value={afterLabel}
                    onChange={(e) => setAfterLabel(e.target.value)}
                    aria-label="Etiqueta imagen Después"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
                  />
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-emerald-400">
                    <ImagePlus className="h-4 w-4 text-emerald-600" />
                    {afterImg ? 'Cambiar imagen DESPUÉS' : 'Subir imagen DESPUÉS'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) readFileAsDataUrl(f, setAfterImg)
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {beforeImg && afterImg ? (
                <div className="space-y-3">
                  <div className="relative mx-auto aspect-[16/9] max-h-[380px] w-full overflow-hidden rounded-2xl border border-slate-300 bg-slate-950 select-none">
                    {/* Capa base: DESPUÉS */}
                    <img
                      src={afterImg}
                      alt={afterLabel}
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                    {/* Capa recortada: ANTES */}
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                    >
                      <img
                        src={beforeImg}
                        alt={beforeLabel}
                        className="h-full w-full object-contain"
                      />
                    </div>

                    {/* Línea divisoria vertical */}
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)]"
                      style={{ left: `${sliderPos}%` }}
                    >
                      <span className="absolute top-1/2 -left-4 -translate-y-1/2 grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-indigo-600 text-white shadow-lg">
                        <Columns2 className="h-4 w-4" />
                      </span>
                    </div>

                    <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-slate-900/80 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                      {beforeLabel}
                    </span>
                    <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-emerald-700/85 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                      {afterLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5">
                    <span className="text-xs font-bold text-slate-600 whitespace-nowrap">Antes</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sliderPos}
                      onChange={(e) => setSliderPos(Number(e.target.value))}
                      aria-label="Deslizador de comparación Antes y Después"
                      className="w-full accent-indigo-600 cursor-ew-resize"
                    />
                    <span className="text-xs font-bold text-emerald-700 whitespace-nowrap">Después</span>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 py-12 text-center space-y-2">
                  <Columns2 className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="text-sm font-semibold text-slate-700">Subí ambas imágenes o tocá &ldquo;Cargar ejemplo comparativo&rdquo;</p>
                  <p className="text-xs text-slate-500">Ideal para mostrar evolución de ortodoncia, endodoncias o blanqueamientos al paciente.</p>
                </div>
              )}
            </div>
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

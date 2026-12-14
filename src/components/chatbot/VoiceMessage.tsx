import { useEffect, useRef, useState } from 'react'
import { Mic, Paperclip, Square } from 'lucide-react'

type Props = { disabled: boolean; onSend: (text: string) => void }
const LIMIT = 60
const style = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-50 disabled:opacity-50'
const failed = 'No se pudo transcribir el audio. Revisa tu conexión para descargar el modelo o escribe la consulta.'

export function VoiceMessage({ disabled, onSend }: Props) {
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [recording, setRecording] = useState(false)
  const [preview, setPreview] = useState('')
  const [transcript, setTranscript] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const worker = useRef<Worker | null>(null)
  const version = useRef(0)
  const timer = useRef<number | undefined>(undefined)
  const timeout = useRef<number | undefined>(undefined)

  function release() {
    version.current++
    window.clearInterval(timer.current)
    window.clearTimeout(timeout.current)
    const active = recorder.current
    if (active && active.state !== 'inactive') active.stop()
    active?.stream.getTracks().forEach(track => track.stop())
    recorder.current = null
    worker.current?.terminate()
    worker.current = null
  }

  useEffect(() => release, [])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  function reset(message = '') {
    release()
    setStatus('')
    setError(message)
    setRecording(false)
    setPreview('')
    setTranscript(null)
  }

  async function analyze(blob: Blob) {
    reset()
    const id = version.current
    if (!blob.type.startsWith('audio/') || !blob.size || blob.size > 5 * 1024 * 1024) {
      reset('Selecciona un audio de hasta 5 MB y 60 segundos.')
      return
    }
    setStatus('Preparando el audio…')
    try {
      const context = new OfflineAudioContext(1, 1, 16000)
      const decoded = await context.decodeAudioData(await blob.arrayBuffer())
      if (id !== version.current) return
      if (decoded.duration > LIMIT + 0.5) return reset('El audio supera los 60 segundos. Graba uno más corto.')
      const samples = decoded.getChannelData(0)
      if (!samples.some(value => Math.abs(value) > 0.005)) return reset('No se escucha la voz. Intenta grabar más cerca del micrófono.')
      setPreview(URL.createObjectURL(blob))
      setStatus('Preparando el modelo de voz. La primera descarga puede tardar…')
      const local = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' })
      worker.current = local
      timeout.current = window.setTimeout(() => reset(failed), 120000)
      local.onerror = () => { if (id === version.current) reset(failed) }
      local.onmessage = ({ data }) => {
        if (id !== version.current) return
        if (data.status) return setStatus(data.status)
        if (data.error) return reset(failed)
        if (!data.text) return reset('No se entendió el mensaje. Intenta grabarlo otra vez.')
        release()
        setStatus('')
        setTranscript(data.text)
      }
      local.postMessage(samples)
    } catch {
      if (id === version.current) reset('No se pudo leer este audio. Prueba otro formato o escribe tu consulta.')
    }
  }

  async function record() {
    reset()
    const id = version.current
    setStatus('Esperando permiso del micrófono…')
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (id !== version.current) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      const active = new MediaRecorder(stream)
      const chunks: Blob[] = []
      recorder.current = active
      active.ondataavailable = event => chunks.push(event.data)
      active.onerror = () => { if (id === version.current) reset('No se pudo grabar. Intenta nuevamente.') }
      active.onstop = () => {
        if (id === version.current) void analyze(new Blob(chunks, { type: active.mimeType || chunks[0]?.type }))
      }
      active.start()
      setRecording(true)
      setStatus('')
      setSeconds(0)
      const start = Date.now()
      timer.current = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 500)
      timeout.current = window.setTimeout(() => { if (active.state === 'recording') active.stop() }, LIMIT * 1000)
    } catch {
      stream?.getTracks().forEach(track => track.stop())
      if (id === version.current) reset('No se pudo acceder al micrófono. Revisa el permiso o adjunta un audio.')
    }
  }

  const busy = recording || status || transcript !== null
  return <section aria-label="Mensaje de voz" className="space-y-2 rounded-2xl border border-blue-100 bg-blue-50/70 p-3 text-sm text-slate-800">
    {!busy && <>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled} onClick={record} className={style}><Mic size={18} />Grabar audio</button>
        <button type="button" disabled={disabled} onClick={() => input.current?.click()} className={style}><Paperclip size={17} />Adjuntar audio</button>
        <input hidden type="file" ref={input} accept="audio/*" aria-label="Adjuntar audio" disabled={disabled}
          onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void analyze(file)
          }} />
      </div>
      <p>Hasta 60 s. La voz se procesa aquí; solo se envía el texto que confirmes. Usa Wi-Fi para la primera descarga.</p>
    </>}
    {error && <p role="alert" className="font-medium text-red-800">{error}</p>}
    {status && <p role="status">{status}</p>}
    {preview && <audio className="w-full" controls src={preview} aria-label="Escuchar grabación" />}
    {transcript !== null && <>
      <p>Revisa y corrige lo que entendí antes de enviarlo. Una solicitud de reserva puede crear un turno.</p>
      <textarea aria-label="Transcripción del audio" rows={3} value={transcript} onChange={event => setTranscript(event.target.value)}
        className="block w-full rounded-xl border border-blue-300 bg-white p-3 text-base text-slate-900" />
      {transcript.length > 1000 && <p role="alert">Reduce el mensaje a 1000 caracteres.</p>}
    </>}
    {busy && <div className="flex flex-wrap gap-2">
      {recording && <button type="button" onClick={() => {
        if (recorder.current?.state === 'recording') recorder.current.stop()
      }} className={style}><Square size={16} fill="#be123c" />Detener · {seconds} s</button>}
      {transcript !== null && <button type="button" className="min-h-11 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
        disabled={disabled || !transcript.trim() || transcript.length > 1000}
        onClick={() => { onSend(transcript); reset() }}>Enviar transcripción</button>}
      <button type="button" onClick={() => reset()} className={style}>Cancelar</button>
    </div>}
  </section>
}

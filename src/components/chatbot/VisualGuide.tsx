import { useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { apiRequest } from '../../lib/api'

const guides = {
  cepillado: ['Cepillado a 45°', 'Inclina las cerdas hacia el borde de la encía. Haz movimientos cortos y suaves.'],
  hilo: ['Hilo dental en forma de C', 'Rodea un diente con el hilo y deslízalo suavemente de arriba abajo.'],
  guia_turno: ['Reserva de turno', 'Mis turnos', 'Solicitar nuevo turno', 'Profesional, fecha y hora', 'Confirmar turno'],
  guia_reporte: ['Envío de un reporte', 'Mis reportes', 'Nuevo reporte', 'Pieza y síntomas', 'Enviar reporte'],
}

export type VisualTopic = keyof typeof guides
export function topicFor(intent: string): VisualTopic | undefined {
  return Object.hasOwn(guides, intent) ? intent as VisualTopic : undefined
}

function Illustration({ topic }: { topic: VisualTopic }) {
  const [name, ...steps] = guides[topic]
  if (steps.length > 1) {
    return <svg role="img" aria-label={name + ': ' + steps.join(', ')} viewBox="0 0 270 188" className="mx-auto max-w-sm">
      <rect x="13" y="3" width="244" height="182" rx="15" fill="white" stroke="#93c5fd" />
      <path d="M37 31v119" stroke="#60a5fa" strokeWidth="3" />
      {steps.map((step, index) => <g key={step} transform={'translate(0 ' + (30 + index * 42) + ')'}>
        <circle cx="37" cy="0" r="13" fill="#1d4ed8" />
        <text x="37" y="5" fill="white" textAnchor="middle" fontWeight="bold" fontSize="14">{index + 1}</text>
        <rect x="59" y="-16" rx="8" width="188" height="32" fill={index === 3 ? '#0f766e' : '#eff6ff'} />
        <text x="69" y="5" fontSize="13" fontWeight="600" fill={index === 3 ? 'white' : '#172554'}>{step}</text>
      </g>)}
    </svg>
  }
  return <figure>
    <svg role="img" aria-label={name} viewBox="0 0 268 155" className="mx-auto max-w-sm">
      <rect width="268" height="155" rx="12" fill="#ecfeff" />
      <path fill="#fda4af" d="M0 85Q45 65 93 85T180 85T268 85V155H0Z" />
      {[26, 92, 158].map(x => <path key={x} transform={'translate(' + x + ' 0)'}
        d="M8 87Q0 68 4 48Q8 28 32 36Q59 28 62 50Q66 70 56 87Q32 99 8 87Z" fill="#fffdf5" stroke="#7da4c5" strokeWidth="2" />)}
      {topic === 'cepillado' ? <g>
        <g transform="translate(123 86) rotate(-45)">
          <rect x="-31" y="-31" width="174" height="15" rx="7" fill="#1d4ed8" />
          {[-24, -16, -8, 0, 8, 16, 24].map(x => <path key={x} d={'M' + x + ' -16v16'} stroke="#0891b2" strokeWidth="6" />)}
        </g>
        <path d="M148 84h86M148 84l40-40" stroke="#155e75" strokeDasharray="4 3" strokeWidth="2" />
        <text x="195" y="73" fontWeight="bold" fill="#164e63" fontSize="17">45°</text>
        <path d="M80 125h69m-60-8-9 8 9 8m51-16 9 8-9 8" stroke="#172554" strokeLinecap="round" strokeWidth="3" fill="none" />
      </g> : <g strokeWidth="4" fill="none" strokeLinecap="round">
        <path d="M8 15Q93 8 92 53Q88 82 103 85Q120 95 151 86" stroke="#1d4ed8" />
        <path d="M69 45v39m-7-30 7-9 7 9m-14 20 7 10 7-10" stroke="#155e75" />
      </g>}
    </svg>
    <figcaption className="mt-2 text-sm leading-relaxed text-slate-800">{steps[0]}</figcaption>
  </figure>
}

export function VisualGuide({ topic, open, token }: { topic: VisualTopic; open: boolean; token: string }) {
  const [visible, setVisible] = useState(open)
  const [illustration, setIllustration] = useState<string>()
  const [pending, setPending] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  async function generate() {
    setPending(true)
    try {
      const response = await apiRequest<{ image: string } | null>('/chatbot/ilustraciones/' + topic, {
        token, method: 'POST', signal: AbortSignal.timeout(12000),
      })
      if (response?.image && /^data:image\/(png|jpeg);base64,/.test(response.image)) setIllustration(response.image)
      else setUnavailable(true)
    } catch {
      setUnavailable(true)
    } finally {
      setPending(false)
    }
  }

  return <div className="mt-3">
    <button className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800"
      type="button" aria-expanded={visible} onClick={() => setVisible(!visible)}>
      <ImagePlus size={17} />{visible ? 'Ocultar imagen' : 'Ver imagen'}
    </button>
    {visible && <div className="mt-2 rounded-xl bg-white p-3">
      <p className="mb-2 text-sm font-bold text-blue-950">{guides[topic][0]}</p>
      <Illustration topic={topic} />
      {(topic === 'cepillado' || topic === 'hilo') && (
        illustration ? <figure className="mt-3">
          <img className="mx-auto max-h-60 rounded-xl" src={illustration} alt={topic === 'hilo' ? 'Dispensador de hilo dental' : 'Cepillo y pasta dental'} />
          <figcaption className="text-xs text-slate-600">Materiales · Imagen generada con IA, solo ilustrativa.</figcaption>
        </figure> : unavailable ? <p role="status" className="mt-2 text-sm">No hay una ilustración adicional disponible. Puedes usar la guía de arriba.</p>
          : <button className="mt-2 min-h-11 text-left text-sm font-semibold text-blue-800 underline" type="button" disabled={pending} onClick={generate}>
            {pending ? 'Creando ilustración…' : 'Crear imagen de los materiales con IA'}
          </button>
      )}
    </div>}
  </div>
}

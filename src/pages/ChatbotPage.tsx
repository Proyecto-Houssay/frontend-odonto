import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { BookPlus, Check, ChevronDown, Copy, RotateCcw, SendHorizontal, ShieldCheck, Sparkles, Stethoscope } from 'lucide-react'
import { ApiError, apiRequest } from '../lib/api'
import { useAuth } from '../auth/useAuth'
import { roleFromToken, type UserRole } from '../auth/role'
import {
  ChatbotAgendaCard,
  type AgendaAsistente,
  type ReservaChatbotResponse,
} from '../components/chatbot/ChatbotAgendaCard'
import { NoviTooth } from '../components/chatbot/NoviTooth'
import { VoiceMessage } from '../components/chatbot/VoiceMessage'
import { VisualGuide, topicFor, type VisualTopic } from '../components/chatbot/VisualGuide'
import { ChatMarkdown, cleanCitationSnippet } from '../components/chatbot/ChatMarkdown'

type Citation = { id: string; documento: string; version: string; fragmento: string }
type ChatResponse = {
  respuesta: string
  intencion: string
  timestamp: string
  citas?: Citation[]
  accionesSugeridas?: string[]
  agenda?: AgendaAsistente
}
type TurnoPropio = { id: number; fecha: string; hora: string; motivo: string; estado: string; odontologoNombre: string }
type TurnoClinica = {
  id: number
  fecha: string
  hora: string
  motivo?: string
  estado: string
  paciente?: { id?: number; nombre?: string; apellido?: string } | null
  odontologo?: { id?: number; nombre?: string; apellido?: string } | null
}
type ReporteSeguimiento = {
  id: number
  pacienteId: number
  pieza: number
  dolor: number
  sintomas: string
  estado: string
}
type SolicitudTeletriaje = {
  id: number
  motivo?: string
  motivoConsulta?: string
  prioridad?: string
  prioridadEfectiva?: string
  prioridadValidada?: string
  prioridadSugerida?: string
  estado?: string
}
type UsuarioResumen = {
  id: number
  username: string
  nombre: string
  apellido: string
  rol: string
  activo: boolean
}
type OdontologoResumen = {
  id: number
  nombre: string
  apellido: string
  matricula: string
  activo?: boolean
  especialidad?: { id: number; nombre: string } | null
}

type ChatAction = { to: string; label: string }
type Message = {
  id: string
  role: 'user' | 'assistant'
  text: string
  citations?: Citation[]
  actions?: ChatAction[]
  visual?: VisualTopic
  showVisual?: boolean
  noEvidence?: boolean
  agenda?: AgendaAsistente
}

const NO_EVIDENCE = 'No tengo información suficiente'
const LOCAL_GREETING_RESPONSE = '¡Hola! Soy el asistente de NovaDent, **Novi IA**. Puedo explicar cómo cuidar tus dientes, consultar turnos y mostrar los pasos del portal con imágenes. También puedes grabar una pregunta de voz. No reemplazo una consulta odontológica.'
const SCHEDULE_FALLBACK_RESPONSE = 'Ahora no puedo confirmar los horarios ni la disponibilidad porque no hay una fuente vigente aprobada. Consultá tus turnos registrados o comunicate con recepción.'

const ACTIONS: Record<string, ChatAction> = {
  '/mis-reportes': { to: '/mis-reportes', label: 'Mis reportes' },
  '/mi-cuenta': { to: '/mi-cuenta', label: 'Mi Cuenta y Mensajes' },
  '/mis-datos': { to: '/mis-datos', label: 'Mis datos' },
  '/mis-turnos': { to: '/mis-turnos', label: 'Ver mis turnos' },
  '/mi-seguimiento': { to: '/mi-seguimiento', label: 'Mi seguimiento' },
  '/mi-odontograma': { to: '/mi-odontograma', label: 'Ver mi odontograma' },
  '/': { to: '/', label: 'Registrar una observación' },
  '/turnos': { to: '/turnos', label: 'Agenda de turnos' },
  '/seguimiento': { to: '/seguimiento', label: 'Seguimiento de pacientes' },
  '/historias-clinicas': { to: '/historias-clinicas', label: 'Historias clínicas' },
  '/odontograma': { to: '/odontograma', label: 'Odontograma clínico' },
  '/teletriaje': { to: '/teletriaje', label: 'Cola de teletriaje' },
  '/dra-ziegler': { to: '/dra-ziegler', label: 'Dra. Ziegler · Gemini' },
  '/usuarios': { to: '/usuarios', label: 'Gestión de Usuarios' },
  '/odontologos': { to: '/odontologos', label: 'Equipo de Odontólogos' },
  '/informes': { to: '/informes', label: 'Informes operativos' },
  '/pacientes': { to: '/pacientes', label: 'Recepción de pacientes' },
}

export const SUGGESTIONS_BY_ROLE: Record<UserRole, readonly string[]> = {
  PACIENTE: [
    '¿Cuándo es mi próximo turno?',
    '¿Qué turnos tienen disponibles?',
    'Muéstrame una imagen del cepillado',
    '¿Cómo uso el hilo dental?',
    '¿Cómo envío un reporte?',
    '¿Cómo solicito un turno?',
    '¿Cuánto sale una limpieza dental?',
    'Me duele la muela de juicio',
    '¿Qué obras sociales atienden?',
    '¿Qué doctores disponibles hay?',
  ],
  ODONTOLOGO: [
    '¿Qué turnos de pacientes tengo agendados?',
    'Ver reportes clínicos y seguimiento de pacientes',
    '¿Hay casos pendientes en teletriaje?',
    'Consultar protocolo clínico de urgencias',
    'Abrir a la Dra. Ziegler · Gemini',
  ],
  ADMINISTRADOR: [
    'Resumen operativo del sistema (usuarios, odontólogos y turnos)',
    '¿Qué turnos tienen disponibles?',
    '¿Qué doctores disponibles hay?',
    'Quiero sacar un turno',
    '¿Cómo agregar o actualizar documentos en la base de conocimiento?',
  ],
  RECEPCIONISTA: [
    'Quiero asignar un turno',
    '¿Qué obras sociales y horarios están vigentes?',
    '¿Qué obras sociales y prepagas atienden?',
    '¿Cuáles son los medios de pago y financiación?',
    '¿Cuáles son los horarios de atención y guardias?',
    '¿Cuáles son los aranceles particulares de referencia?',
    '¿Qué turnos hay programados para hoy?',
    '¿Qué odontólogos están activos y qué especialidad tienen?',
    '¿Qué documentación debe presentar un paciente nuevo?',
  ],
}

const ROLE_HEADER_CONFIG: Record<
  UserRole,
  { eyebrow: string; title: string; subtitle: string; emptyPrompt: string }
> = {
  PACIENTE: {
    eyebrow: 'NovaDent · Asistente dental',
    title: 'Novi IA',
    subtitle:
      'Guías de cuidado bucal y ayuda paso a paso con el portal. No sustituye la consulta odontológica.',
    emptyPrompt:
      'Hola, soy Novi IA. Puedes escribir, grabar un audio o pedirme una imagen. ¿Qué necesitas?',
  },
  ODONTOLOGO: {
    eyebrow: 'Copiloto Clínico Novadent',
    title: 'Copiloto Clínico IA · Odontología',
    subtitle:
      'Asistente para consulta rápida de turnos agendados por pacientes, reportes clínicos pendientes, teletriaje y protocolos documentados.',
    emptyPrompt:
      'Consultá los turnos agendados por pacientes, revisá reportes clínicos pendientes de seguimiento, verificá la cola de teletriaje o abrí herramientas de diagnóstico.',
  },
  ADMINISTRADOR: {
    eyebrow: 'Administración e Inteligencia RAG',
    title: 'Asistente de Gestión y Base de Conocimiento (Admin)',
    subtitle:
      'Panel de control del asistente IA, auditoría operativa de usuarios/profesionales y carga de fuentes oficiales RAG.',
    emptyPrompt:
      'Ejecutá diagnósticos en vivo sobre cuentas, plantel profesional y turnos del día, o utilizá el panel inferior para indexar fuentes oficiales en la base de conocimiento.',
  },
  RECEPCIONISTA: {
    eyebrow: 'Admisión y Turnos',
    title: 'Asistente de Recepción y Agenda',
    subtitle:
      'Asistente inteligente para consultar convenios de obras sociales, horarios, disponibilidad de agenda, odontólogos activos y protocolos de admisión.',
    emptyPrompt:
      'Consultá convenios vigentes de obras sociales, horarios de atención, turnos programados del día, profesionales activos o requisitos para pacientes.',
  },
}

const KNOWLEDGE_TEMPLATES = [
  {
    label: 'Horarios y Guardia',
    source: 'horarios-atencion.md',
    version: '1.0',
    content:
      '## Horarios de Atención Clínica\nLa clínica NovaDent atiende de lunes a viernes de 08:30 a 19:30 hs y sábados de 09:00 a 13:00 hs.\n\n## Guardia Odontológica\nLas urgencias por dolor agudo o traumatismos se priorizan mediante el módulo de Teletriaje.',
  },
  {
    label: 'Obras Sociales y Coberturas',
    source: 'obras-sociales-convenios.md',
    version: '1.0',
    content:
      '## Obras Sociales y Prepagas Vigentes\nAtendemos por reintegro y convenios directos en Odontología General, Endodoncia, Ortodoncia y Odontopediatría. Presentar credencial vigente y DNI en recepción.',
  },
  {
    label: 'Protocolo Clínico de Urgencias',
    source: 'protocolo-urgencias.md',
    version: '1.0',
    content:
      '## Protocolo de Urgencias Odontológicas\n1. Clasificar nivel de dolor (escala EVA 1-10) en Teletriaje.\n2. Evaluar signos de infección o inflamación aguda.\n3. Registrar hallazgo en Historia Clínica y Odontograma antes de intervenir.',
  },
]

function createMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + String(Math.random()).slice(2)
}

function normalizar(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-AR')
}

function limpiarTexto(text: string) {
  return normalizar(text).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

function esSaludoLocal(text: string) {
  const clean = limpiarTexto(text)
  if (!clean) return false
  if (/\b(turno|turnos|cita|citas|horario|horarios|disponib|doctor|doctora|doctores|odontologo|odontologa|odontologos|profesional|profesionales|dentista|medico|sacar|reservar|agendar|precio|costo|obra social|dolor|diente|odontograma|tratamiento|implante|limpieza|usuario|reporte|teletriaje|resumen|auditar)\b/.test(clean)) {
    return false
  }
  return /^(hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|que tal|como estas|gracias|muchas gracias|ayuda)(\s+(como estas|que tal|buen dia|buenos dias|buenas tardes|buenas noches|gracias|por favor|asistente|novadent))*$/.test(clean)
    || clean.includes('en que me podes ayudar')
    || clean.includes('que podes hacer')
}

function esEmergenciaLocal(clean: string) {
  return /\b(cuesta respirar|no puedo respirar|falta el aire|dificultad para respirar|no puedo tragar|cuesta tragar|hemorragia|sangrado abundante|no para de sangrar)\b/.test(clean)
}

const LOCAL_EMERGENCY_RESPONSE =
  'Si te cuesta respirar, no podés tragar o tenés un sangrado que no frena, acudí a una guardia o llamá a emergencias ahora mismo. No esperes a tu próximo turno.'

function notifyTurnoBooked() {
  window.dispatchEvent(new CustomEvent('novadent:turno-booked'))
}

function preguntaTurnoPropio(text: string) {
  const normalized = normalizar(text)
  // Si está preguntando por turnos disponibles u horarios generales de la clínica (y no por sus propios turnos)
  if (/\b(disponib|libres|horarios?|abren|atienden)\b/.test(normalized) && !/\b(mi|mis|tengo|asignad|sacado)\b/.test(normalized)) {
    return false
  }

  return /\bmis?\b.*\b(turnos?|citas?)\b/.test(normalized)
    || /\b(turnos?|citas?)\b.*\b(tengo|asignad|registrad|sacad|programad|mio|mios)\b/.test(normalized)
    || /\b(cuando|cual|que|tengo)\b.*\b(mi|mis)\b.*\b(turnos?|citas?)/.test(normalized)
    || /\b(que|cuales)\b.*\b(turnos?|citas?)\b.*\b(tengo|registrad|asignad)/.test(normalized)
    || /\bproximo\b.*\b(turno|cita)\b/.test(normalized)
    || /^(que|cuales|ver|consultar|mostrar)\s+(turnos?|citas?)(\s+tengo)?$/.test(normalized.trim())
    || /^tengo\s+(algun\s+)?(turno|cita)/.test(normalized.trim())
}

function preguntaHorarioODisponibilidad(text: string) {
  const normalized = normalizar(text)
  return /\b(horarios?|disponibilidad|disponibles?|atienden|abren|dias de atencion|turnos libres)\b/.test(normalized)
}

function formatoFecha(fecha: string) {
  return new Date(fecha + 'T12:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
}

function localDateIso() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function accionesDesde(values?: string[]) {
  return (values || []).map(value => ACTIONS[value]).filter((value): value is ChatAction => Boolean(value))
}

function respuestaTurnos(turnos: TurnoPropio[]): string {
  if (!turnos || turnos.length === 0) {
    return 'No tenés turnos registrados en tu ficha clínica. Para solicitar uno, podés usar el botón "Solicitar nuevo turno" en Mis turnos o consultar con recepción.'
  }

  const now = new Date()
  const activos = turnos.filter(item => item.estado !== 'CANCELADO')
  const futuros = activos
    .filter(item => new Date(item.fecha + 'T' + item.hora).getTime() >= now.getTime())
    .sort((a, b) => new Date(a.fecha + 'T' + a.hora).getTime() - new Date(b.fecha + 'T' + b.hora).getTime())

  if (futuros.length > 0) {
    const next = futuros[0]
    const detalleProximo = `Tu próximo turno registrado es el ${formatoFecha(next.fecha)} a las ${next.hora.slice(0, 5)} hs (${next.motivo}), con ${next.odontologoNombre}.`
    if (futuros.length === 1) {
      return detalleProximo
    }
    const otros = futuros.slice(1).map(t => `• ${formatoFecha(t.fecha)} a las ${t.hora.slice(0, 5)} hs — ${t.motivo} con ${t.odontologoNombre} (${t.estado})`).join('\n')
    return `${detalleProximo}\n\nOtros turnos futuros programados:\n${otros}`
  }

  // Si no hay turnos futuros pendientes, informar los turnos registrados existentes en la ficha
  const pasados = [...turnos].sort((a, b) => new Date(b.fecha + 'T' + b.hora).getTime() - new Date(a.fecha + 'T' + a.hora).getTime())
  const lista = pasados.slice(0, 3).map(t => `• ${formatoFecha(t.fecha)} a las ${t.hora.slice(0, 5)} hs — ${t.motivo} con ${t.odontologoNombre} (${t.estado})`).join('\n')

  return `En tu ficha clínica registrás:\n${lista}\n\nActualmente no tenés turnos futuros pendientes posteriores a esa fecha. Podés solicitar un nuevo turno desde la sección "Mis turnos" o consultar con recepción.`
}

export function ChatbotPage({ compact = false }: { compact?: boolean } = {}) {
  const { session } = useAuth()
  const resolvedRole: UserRole =
    session?.role || (session?.token ? roleFromToken(session.token) : null) || 'PACIENTE'

  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null)
  const conversationRef = useRef<HTMLElement | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)
  const isStaff = resolvedRole !== 'PACIENTE'

  useEffect(() => {
    if (conversationRef.current) {
      conversationRef.current.scrollTop = conversationRef.current.scrollHeight
    }
  }, [messages, loading])

  useEffect(() => {
    const textarea = composerRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`
  }, [question])

  async function handleCopyMessage(messageId: string, text: string) {
    try {
      await navigator.clipboard?.writeText(text)
      setCopiedMessageId(messageId)
      window.setTimeout(() => {
        setCopiedMessageId(current => (current === messageId ? null : current))
      }, 1800)
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendQuestion(question)
    }
  }

  function handleAgendaBooked(reserva: ReservaChatbotResponse) {
    notifyTurnoBooked()
    setMessages(current => [
      ...current,
      {
        id: createMessageId(),
        role: 'assistant',
        text: reserva.mensaje,
        actions: [isStaff ? ACTIONS['/turnos'] : ACTIONS['/mis-turnos']],
      },
    ])
  }

  // Estado para ingesta de documentos RAG (solo ADMINISTRADOR)
  const [docSource, setDocSource] = useState('')
  const [docVersion, setDocVersion] = useState('1.0')
  const [docContent, setDocContent] = useState('')
  const [ingesting, setIngesting] = useState(false)
  const [ingestFeedback, setIngestFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  async function handleOdontologoQuestion(text: string, token: string): Promise<Omit<Message, 'id' | 'role'>> {
    const norm = normalizar(text)

    if (esSaludoLocal(text)) {
      return {
        text: '¡Hola, colega! Soy tu Copiloto Clínico en NovaDent. Puedo resumir los turnos que los pacientes agendaron hoy, verificar reportes de seguimiento dental pendientes, consultar la cola de teletriaje o abrir a la Dra. Ziegler.',
        actions: [
          ACTIONS['/turnos'],
          ACTIONS['/seguimiento'],
          ACTIONS['/dra-ziegler'],
          ACTIONS['/historias-clinicas'],
        ],
      }
    }

    if (
      /\b(turnos?|agenda|pacientes.*agendados|citas|hoy|proximos)\b/.test(norm) &&
      !/\b(disponib|libres?|sacar|reservar|agendar)\b/.test(norm)
    ) {
      try {
        const turnos = await apiRequest<TurnoClinica[]>('/turnos', { token })
        const activos = (Array.isArray(turnos) ? turnos : []).filter(t => t.estado !== 'CANCELADO')
        const hoy = localDateIso()
        const deHoy = activos.filter(t => t.fecha === hoy)
        const proximos = activos
          .filter(t => t.fecha >= hoy)
          .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))
          .slice(0, 5)

        if (proximos.length === 0) {
          return {
            text: 'Actualmente no hay turnos futuros activos agendados en el consultorio.',
            actions: [ACTIONS['/turnos'], ACTIONS['/historias-clinicas']],
          }
        }

        const detalle = proximos
          .map(t => {
            const pac = t.paciente
              ? `${t.paciente.nombre || ''} ${t.paciente.apellido || ''}`.trim()
              : 'Paciente registrado'
            return `• ${t.fecha} ${t.hora.slice(0, 5)} hs — ${pac} (${t.motivo || 'Consulta clínica'} · ${t.estado})`
          })
          .join('\n')

        return {
          text: `Resumen de agenda clínica: hay ${activos.length} turno(s) activo(s) (${deHoy.length} para hoy).\nPróximos turnos de pacientes:\n${detalle}`,
          actions: [ACTIONS['/turnos'], ACTIONS['/seguimiento'], ACTIONS['/historias-clinicas']],
        }
      } catch {
        return {
          text: 'No pude consultar los turnos agendados en este momento. Podés abrir directamente la agenda clínica.',
          actions: [ACTIONS['/turnos'], ACTIONS['/historias-clinicas']],
        }
      }
    }

    if (/\b(reportes?|seguimiento|observaciones)\b/.test(norm)) {
      try {
        const reportes = await apiRequest<ReporteSeguimiento[]>('/seguimiento/reportes', { token })
        const lista = Array.isArray(reportes) ? reportes : []
        const pendientes = lista.filter(r => r.estado === 'PENDIENTE')
        const resumenPendientes = pendientes
          .slice(0, 3)
          .map(r => `• Pieza ${r.pieza} (Dolor ${r.dolor}/10): ${r.sintomas}`)
          .join('\n')

        return {
          text:
            lista.length === 0
              ? 'No hay reportes de seguimiento enviados por pacientes en este momento.'
              : `Seguimiento clínico: se registran ${lista.length} reporte(s) en total y ${pendientes.length} pendiente(s) de revisión profesional.${resumenPendientes ? '\n' + resumenPendientes : ''}`,
          actions: [ACTIONS['/seguimiento'], ACTIONS['/odontograma']],
        }
      } catch {
        return {
          text: 'Podés revisar las observaciones de dolor y evolución de los pacientes en el módulo de Seguimiento Clínico.',
          actions: [ACTIONS['/seguimiento'], ACTIONS['/odontograma']],
        }
      }
    }

    if (/\b(teletriaje|solicitudes|cola|prioridad)\b/.test(norm)) {
      try {
        const solicitudes = await apiRequest<SolicitudTeletriaje[]>('/teletriaje/solicitudes', { token })
        const lista = Array.isArray(solicitudes) ? solicitudes : []
        return {
          text:
            lista.length === 0
              ? 'No hay casos pendientes en la cola de teletriaje en este momento.'
              : `Hay ${lista.length} solicitud(es) registrada(s) en la cola de teletriaje para validación de prioridad clínica.`,
          actions: [ACTIONS['/teletriaje'], ACTIONS['/turnos']],
        }
      } catch {
        return {
          text: 'Abrí el módulo de Teletriaje para validar la prioridad de casos remotos y asignar videoconsultas.',
          actions: [ACTIONS['/teletriaje'], ACTIONS['/turnos']],
        }
      }
    }

    if (/\b(ziegler|gemini|radiograf|imagen|hallazgo)\b/.test(norm)) {
      return {
        text: 'La Dra. Ziegler ofrece orientación informativa sobre imágenes y referencias de costo. No determina qué brackets necesita una persona ni guarda el análisis en la historia clínica.',
        actions: [ACTIONS['/dra-ziegler'], ACTIONS['/historias-clinicas'], ACTIONS['/odontograma']],
      }
    }

    try {
      const response = await apiRequest<ChatResponse>('/chatbot/ask', {
        signal: AbortSignal.timeout(14000),
        method: 'POST',
        token,
        body: { mensaje: text },
      })
      if (response.agenda?.turnoConfirmado) {
        notifyTurnoBooked()
      }
      return {
        text: response.respuesta,
        citations: response.citas ?? [],
        actions: [
          ACTIONS['/turnos'],
          ACTIONS['/seguimiento'],
          ACTIONS['/historias-clinicas'],
          ACTIONS['/odontograma'],
        ],
        noEvidence: !response.citas?.length && !response.agenda && response.respuesta.startsWith(NO_EVIDENCE),
        agenda: response.agenda,
      }
    } catch {
      return {
        text: 'Protocolo clínico asistido: recordá verificar la anamnesis en Historia Clínica, registrar hallazgos por pieza en el Odontograma con firma digital y validar casos agudos en Teletriaje o Seguimiento.',
        actions: [
          ACTIONS['/turnos'],
          ACTIONS['/seguimiento'],
          ACTIONS['/historias-clinicas'],
          ACTIONS['/odontograma'],
        ],
      }
    }
  }

  async function handleAdminQuestion(text: string, token: string): Promise<Omit<Message, 'id' | 'role'> | null> {
    const norm = normalizar(text)

    if (esSaludoLocal(text)) {
      return {
        text: '¡Hola! Soy el Asistente de Gestión y Auditoría para Administración. Puedo generar un resumen en vivo de usuarios, odontólogos activos y turnos del sistema, o ayudarte a cargar nuevas fuentes oficiales en la base de conocimiento RAG.',
        actions: [
          ACTIONS['/usuarios'],
          ACTIONS['/odontologos'],
          ACTIONS['/informes'],
          ACTIONS['/turnos'],
        ],
      }
    }

    if (/\b(conocimiento|rag|documentos?|fuentes?|indexar|agregar.*documento|actualizar.*documento)\b/.test(norm)) {
      return {
        text: 'Para agregar o actualizar documentos en la base de conocimiento RAG, completá el formulario "Cargar Fuente Oficial a la Base de Conocimiento (RAG)" ubicado debajo de este chat. Indicá el identificador del archivo (ej. horarios.md), la versión y el contenido en formato Markdown.',
        actions: [ACTIONS['/usuarios'], ACTIONS['/informes']],
      }
    }

    if (
      !/\b(disponib|sacar|reservar|agendar|doctores disponibles)\b/.test(norm) &&
      /\b(resumen|operativo|sistema|usuarios?|plantel|turnos.*hoy|cuantos turnos|auditar|modulos|roles)\b/.test(
        norm
      )
    ) {
      const [usersRes, dentistsRes, turnosRes] = await Promise.allSettled([
        apiRequest<UsuarioResumen[]>('/usuarios', { token }),
        apiRequest<OdontologoResumen[]>('/odontologos', { token }),
        apiRequest<TurnoClinica[]>('/turnos', { token }),
      ])

      const users = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : []
      const dentists =
        dentistsRes.status === 'fulfilled' && Array.isArray(dentistsRes.value) ? dentistsRes.value : []
      const turnos = turnosRes.status === 'fulfilled' && Array.isArray(turnosRes.value) ? turnosRes.value : []

      const activeUsers = users.filter(u => u.activo).length
      const activeDentists = dentists.filter(d => d.activo !== false)
      const hoy = localDateIso()
      const turnosHoy = turnos.filter(t => t.fecha === hoy && t.estado !== 'CANCELADO').length
      const turnosActivos = turnos.filter(t => t.estado !== 'CANCELADO').length

      const listaProfesionales =
        activeDentists.length > 0
          ? activeDentists
              .slice(0, 5)
              .map(
                d =>
                  `• Dr./Dra. ${d.nombre} ${d.apellido} (MP ${d.matricula}${
                    d.especialidad?.nombre ? ' · ' + d.especialidad.nombre : ''
                  })`
              )
              .join('\n')
          : '• Sin profesionales activos registrados.'

      return {
        text:
          `Diagnóstico operativo del sistema en tiempo real:\n` +
          `• Cuentas de usuario: ${users.length} registradas (${activeUsers} activas).\n` +
          `• Plantel odontológico: ${activeDentists.length} profesional(es) activo(s) de ${dentists.length} registrado(s).\n` +
          `• Agenda de turnos: ${turnosActivos} turno(s) activo(s) (${turnosHoy} programado(s) para hoy).\n\n` +
          `Plantel activo:\n${listaProfesionales}`,
        actions: [
          ACTIONS['/usuarios'],
          ACTIONS['/odontologos'],
          ACTIONS['/informes'],
          ACTIONS['/turnos'],
        ],
      }
    }

    return null
  }

  async function handleRecepcionistaQuestion(
    text: string,
    token: string
  ): Promise<Omit<Message, 'id' | 'role'>> {
    const norm = normalizar(text)

    if (esSaludoLocal(text)) {
      return {
        text: '¡Hola! Soy el Asistente de Recepción y Agenda. Puedo informarte los turnos programados del día, listar qué odontólogos y especialidades están activos, detallar convenios de obras sociales y horarios de atención, o responder cualquier duda administrativa.',
        actions: [ACTIONS['/turnos'], ACTIONS['/pacientes'], ACTIONS['/odontologos'], ACTIONS['/teletriaje']],
      }
    }

    // Consultas operativas directas sobre datos en vivo (solo consultas de estado sobre los turnos programados hoy)
    if (
      /\b(turnos? hoy|agenda hoy|programados hoy|turnos de hoy|agenda de hoy|programados para hoy|cuantos turnos hay hoy)\b/.test(norm) &&
      !/\b(obra|horario|precio|cobertura|requisito|disponib|sacar|reservar|asignar|agendar|dar|otorgar|nuevo|libre|manana|lunes|martes|miercoles|jueves|viernes|sabado|doctor|odontologo|con|para)\b/.test(norm.replace(/\bpara hoy\b/g, ''))
    ) {
      try {
        const turnos = await apiRequest<TurnoClinica[]>('/turnos', { token })
        const activos = (Array.isArray(turnos) ? turnos : []).filter(t => t.estado !== 'CANCELADO')
        const hoy = localDateIso()
        const deHoy = activos.filter(t => t.fecha === hoy).sort((a, b) => a.hora.localeCompare(b.hora))
        const detalleHoy = deHoy.length > 0
          ? '\n\nTurnos de hoy:\n' + deHoy.slice(0, 5).map(t => `• ${t.hora.slice(0, 5)} hs — ${t.paciente ? `${t.paciente.nombre} ${t.paciente.apellido}` : 'Paciente'} con Dr./Dra. ${t.odontologo ? `${t.odontologo.nombre} ${t.odontologo.apellido}` : 'Profesional'} (${t.motivo || 'Consulta'})`).join('\n')
          : ''
        return {
          text: `Estado de agenda para recepción: hay ${deHoy.length} turno(s) programado(s) para hoy y ${activos.length} turno(s) activo(s) en total.${detalleHoy}`,
          actions: [ACTIONS['/turnos'], ACTIONS['/pacientes']],
        }
      } catch {
        return {
          text: 'No pude consultar los turnos ahora. Abrí la agenda de turnos para verificar horarios disponibles.',
          actions: [ACTIONS['/turnos'], ACTIONS['/pacientes']],
        }
      }
    }

    if (
      /\b(odontologos?|profesionales|especialidad|activos|plantel|doctores)\b/.test(norm) &&
      !/\b(obra|horario|prepaga|cobertura|precio|disponib|agenda|turno|sacar|reservar|asignar|agendar)\b/.test(norm)
    ) {
      try {
        const dentists = await apiRequest<OdontologoResumen[]>('/odontologos', { token })
        const activos = (Array.isArray(dentists) ? dentists : []).filter(d => d.activo !== false)
        const detalle = activos
          .slice(0, 6)
          .map(
            d =>
              `• Dr./Dra. ${d.nombre} ${d.apellido} — ${
                d.especialidad?.nombre || 'Odontología General'
              } (MP ${d.matricula})`
          )
          .join('\n')
        return {
          text:
            activos.length === 0
              ? 'No hay odontólogos activos registrados en el directorio.'
              : `Profesionales activos para asignar turnos (${activos.length}):\n${detalle}`,
          actions: [ACTIONS['/odontologos'], ACTIONS['/turnos']],
        }
      } catch {
        return {
          text: 'Consultá el directorio completo de profesionales en la sección de Odontólogos.',
          actions: [ACTIONS['/odontologos'], ACTIONS['/turnos']],
        }
      }
    }

    if (/\b(alta.*ficha|fichas?|nuevo paciente|registrar paciente|ir a recepcion)\b/.test(norm)) {
      return {
        text: 'Para dar de alta o gestionar pacientes, ingresá al módulo de Recepción de pacientes. Podés buscar por DNI o apellido, registrar nuevos pacientes con sus datos de contacto y consultar sus turnos asociados.',
        actions: [ACTIONS['/pacientes'], ACTIONS['/turnos']],
      }
    }

    if (/\b(teletriaje|cola de teletriaje|urgencias? de teletriaje)\b/.test(norm)) {
      try {
        const solicitudes = await apiRequest<SolicitudTeletriaje[]>('/teletriaje/solicitudes', { token })
        const lista = Array.isArray(solicitudes) ? solicitudes : []
        const urgentes = lista.filter(s => {
          const prio = (s.prioridadEfectiva || s.prioridadValidada || s.prioridadSugerida || s.prioridad || '').toUpperCase()
          const motivoText = s.motivoConsulta || s.motivo || ''
          return prio === 'ROJO' || prio === 'AMARILLO' || /urgente|alarma/i.test(motivoText)
        })
        return {
          text: `En la cola de teletriaje hay ${lista.length} solicitud(es) registrada(s)${urgentes.length > 0 ? ` (${urgentes.length} con prioridad alta o signos de alarma)` : ''}. Podés revisar y derivar los casos desde el módulo de teletriaje.`,
          actions: [ACTIONS['/teletriaje'], ACTIONS['/turnos']],
        }
      } catch {
        return {
          text: 'En el módulo de Teletriaje podés revisar las solicitudes virtuales de pacientes, validar su urgencia y coordinar teleconsultas.',
          actions: [ACTIONS['/teletriaje'], ACTIONS['/turnos']],
        }
      }
    }

    // Consulta con motor de Inteligencia RAG del backend
    try {
      const response = await apiRequest<ChatResponse>('/chatbot/ask', {
        signal: AbortSignal.timeout(14000),
        method: 'POST',
        token,
        body: { mensaje: text },
      })
      if (response.agenda?.turnoConfirmado) {
        notifyTurnoBooked()
      }
      return {
        text: response.respuesta,
        citations: response.citas ?? [],
        actions: [ACTIONS['/turnos'], ACTIONS['/pacientes'], ACTIONS['/odontologos'], ACTIONS['/teletriaje']],
        noEvidence: !response.citas?.length && !response.agenda && response.respuesta.startsWith(NO_EVIDENCE),
        agenda: response.agenda,
      }
    } catch {
      // Fallback inteligente enriquecido con la información oficial de la clínica si el backend no responde
      if (/\b(obras? sociales?|prepagas?|coberturas?|convenios?|osde|swiss|galeno|medicus|ioma|pami|accord|sancor)\b/.test(norm)
        || /\b(horarios?|dias?|atencion|abren|atienden|guardia)\b/.test(norm)) {
        return {
          text:
            'Información oficial de recepción — Clínica Dental NovaDent:\n\n' +
            '• **Horarios de atención:** Lunes a viernes de 8:00 a 20:00 hs. Sábados de 9:00 a 14:00 hs.\n' +
            '• **Guardia y urgencias:** Atención prioritaria en horario de consultorio; casos agudos se derivan vía Teletriaje.\n\n' +
            '• **Obras Sociales y Prepagas con convenio vigente:**\n' +
            '  - **OSDE:** Todos los planes (210, 310, 410, 450, 510). Consultas y limpiezas 100% bonificadas.\n' +
            '  - **Swiss Medical:** Planes SMG01, SMG02, SMG20, SMG30, SMG50 y convenios corporativos.\n' +
            '  - **Galeno:** Planes Azul, Plata y Oro.\n' +
            '  - **Medicus:** Planes Azul, Celeste y Family.\n' +
            '  - **IOMA:** Convenio odontológico para consultas, urgencias y odontología general.\n' +
            '  - **PAMI:** Atención odontológica integral para adultos mayores en diagnóstico, urgencias y prótesis.\n' +
            '  - **Accord Salud y Sancor Salud:** Planes integrales con aranceles preferenciales.\n\n' +
            '• **Requisitos para la admisión del paciente:**\n' +
            '  1. DNI físico o digital.\n' +
            '  2. Credencial de obra social o prepaga al día (carnet o app oficial).\n' +
            '  3. Menores de edad acompañados por adulto responsable.',
          actions: [ACTIONS['/turnos'], ACTIONS['/pacientes'], ACTIONS['/odontologos']],
        }
      }

      if (/\b(precios?|aranceles?|costos?|particulares?|cuanto sale|cuanto cuesta|medios de pago|pagos?)\b/.test(norm)) {
        return {
          text:
            'Aranceles y medios de pago en recepción — NovaDent:\n\n' +
            '• **Pacientes con obra social:** Consulta inicial 100% bonificada; copagos según plan de cartilla.\n' +
            '• **Pacientes particulares:** Consulta y diagnóstico inicial $15.000. Limpieza dental (profilaxis) $28.000. Aranceles de ortodoncia, endodoncia e implantes con presupuesto personalizado.\n' +
            '• **Medios de pago aceptados:** Efectivo, tarjeta de débito, tarjeta de crédito (hasta 6 cuotas) y transferencia bancaria.\n' +
            '• **Facturación:** Se emiten facturas A y B para reintegro ante obras sociales con sistema abierto.',
          actions: [ACTIONS['/turnos'], ACTIONS['/pacientes']],
        }
      }

      return {
        text: 'Guía rápida de recepción: podés dar de alta o actualizar fichas en Pacientes, asignar citas por profesional en Agenda de Turnos o gestionar solicitudes en Teletriaje.',
        actions: [ACTIONS['/pacientes'], ACTIONS['/turnos'], ACTIONS['/odontologos'], ACTIONS['/teletriaje']],
      }
    }
  }

  async function sendQuestion(rawText: string, voice = false) {
    const text = rawText.trim()
    if (!text || loading || !session) return

    if (!voice) setQuestion('')
    setMessages(current => [...current, { id: createMessageId(), role: 'user', text }])

    const clean = limpiarTexto(text)
    const visualRequest = /\b(imagen|imagenes|dibujo|ilustracion|visual|no entiendo|no entendi|con dibujos)\b/.test(clean)
    const previous = messages.at(-1)
    if (!isStaff && previous?.visual && /^(?:no (?:lo )?(?:entiendo|entendi) ?)?(?:(?:muestra|mostra|ensena|haz|hace|genera|crea)(?:me)? )?(?:una? |la |con )?(?:imagen|dibujo|ilustracion|imagenes|dibujos)?(?: por favor)?$/.test(clean) && visualRequest) {
      setMessages(current => [...current, {
        id: createMessageId(), role: 'assistant', text: 'Aquí tienes la guía visual, paso a paso.',
        visual: previous.visual, showVisual: true, actions: previous.actions,
      }])
      return
    }

    // Flujo para ODONTOLOGO (Copiloto Clínico)
    if (resolvedRole === 'ODONTOLOGO') {
      setLoading(true)
      try {
        const reply = await handleOdontologoQuestion(text, session.token)
        setMessages(current => [...current, { id: createMessageId(), role: 'assistant', ...reply }])
      } finally {
        setLoading(false)
      }
      return
    }

    // Flujo para RECEPCIONISTA (Asistente de Recepción)
    if (resolvedRole === 'RECEPCIONISTA') {
      setLoading(true)
      try {
        const reply = await handleRecepcionistaQuestion(text, session.token)
        setMessages(current => [...current, { id: createMessageId(), role: 'assistant', ...reply }])
      } finally {
        setLoading(false)
      }
      return
    }

    // Flujo para ADMINISTRADOR (Diagnóstico en vivo + RAG)
    if (resolvedRole === 'ADMINISTRADOR') {
      setLoading(true)
      try {
        const adminReply = await handleAdminQuestion(text, session.token)
        if (adminReply) {
          setMessages(current => [...current, { id: createMessageId(), role: 'assistant', ...adminReply }])
          return
        }
        const response = await apiRequest<ChatResponse>('/chatbot/ask', {
          signal: AbortSignal.timeout(14000),
          method: 'POST',
          token: session.token,
          body: { mensaje: text },
        })
        if (response.agenda?.turnoConfirmado) {
          notifyTurnoBooked()
        }
        setMessages(current => [
          ...current,
          {
            id: createMessageId(),
            role: 'assistant',
            text: response.respuesta,
            citations: response.citas ?? [],
            actions: [ACTIONS['/turnos'], ACTIONS['/usuarios'], ACTIONS['/odontologos'], ACTIONS['/informes']],
            noEvidence: !response.citas?.length && !response.agenda && response.respuesta.startsWith(NO_EVIDENCE),
            agenda: response.agenda,
          },
        ])
      } catch {
        setMessages(current => [
          ...current,
          {
            id: createMessageId(),
            role: 'assistant',
            text: 'No pude consultar el motor RAG en este momento. Podés auditar los módulos directamente desde los accesos de administración.',
            actions: [ACTIONS['/usuarios'], ACTIONS['/odontologos'], ACTIONS['/informes']],
          },
        ])
      } finally {
        setLoading(false)
      }
      return
    }

    // Flujo por defecto para PACIENTE (mantiene 100% compatibilidad con tests existentes)
    if (esEmergenciaLocal(clean)) {
      setMessages(current => [...current, {
        id: createMessageId(),
        role: 'assistant',
        text: LOCAL_EMERGENCY_RESPONSE,
      }])
      return
    }

    if (esSaludoLocal(text) && !/\b(respirar|tragar|sangr\w*|hinch\w*)\b/.test(clean)) {
      const greetingActions = isStaff
        ? [ACTIONS['/turnos'], ACTIONS['/odontologos']]
        : [ACTIONS['/mis-turnos'], ACTIONS['/mi-odontograma'], ACTIONS['/']]
      setMessages(current => [...current, {
        id: createMessageId(),
        role: 'assistant',
        text: LOCAL_GREETING_RESPONSE,
        actions: greetingActions,
      }])
      return
    }

    setLoading(true)
    try {
      if (preguntaTurnoPropio(text) && !isStaff && !/\b(como|donde|respirar|tragar|aire|sangr\w*|hinch\w*|inflam\w*|fiebre|duele|dolor|imagen)\b/.test(clean)) {
        try {
          const turnos = await apiRequest<TurnoPropio[]>('/portal-paciente/turnos', { token: session.token, signal: AbortSignal.timeout(14000) })
          setMessages(current => [...current, {
            id: createMessageId(), role: 'assistant', text: respuestaTurnos(turnos),
            actions: [ACTIONS['/mis-turnos']],
          }])
        } catch (turnosError) {
          const missingProfile = turnosError instanceof ApiError && (turnosError.status === 404 || turnosError.status === 409)
          setMessages(current => [...current, {
            id: createMessageId(),
            role: 'assistant',
            text: missingProfile
              ? 'Todavía no tenés una ficha de paciente vinculada a tu cuenta. Completá tus datos en el portal para consultar tus turnos registrados.'
              : 'No pude consultar tus turnos en este momento. No compartas tus datos personales por el chat; podés revisar el listado de tu cuenta.',
            actions: [ACTIONS['/mis-turnos']],
          }])
        }
      } else {
        const response = await apiRequest<ChatResponse>('/chatbot/ask', {
          signal: AbortSignal.timeout(14000),
          method: 'POST',
          token: session.token,
          body: voice ? { mensaje: text, soloLocal: true } : { mensaje: text },
        })
        const providerFailed = response.intencion === 'error'
        const isSchedule = preguntaHorarioODisponibilidad(text) || response.intencion === 'turno'
        const answer = providerFailed
          ? (isSchedule
              ? SCHEDULE_FALLBACK_RESPONSE
              : 'Ahora no hay fuentes aprobadas disponibles para responder esa consulta y no voy a inventar datos. Podés consultar tus turnos o tu odontograma desde tu cuenta.')
          : response.respuesta
        const defaultScheduleAction = isStaff ? ACTIONS['/turnos'] : ACTIONS['/mis-turnos']
        const actions = providerFailed
          ? (isSchedule ? [defaultScheduleAction] : [defaultScheduleAction, ACTIONS['/mi-odontograma']])
          : (accionesDesde(response.accionesSugeridas).length > 0
              ? accionesDesde(response.accionesSugeridas)
              : (isSchedule && response.intencion !== 'emergencias' ? [ACTIONS['/mis-turnos']] : []))
        if (!providerFailed && response.agenda?.turnoConfirmado) {
          notifyTurnoBooked()
        }
        setMessages(current => [...current, {
          id: createMessageId(),
          role: 'assistant',
          text: answer,
          visual: topicFor(response.intencion),
          showVisual: visualRequest,
          citations: providerFailed ? [] : response.citas ?? [],
          actions,
          noEvidence: !providerFailed && !response.citas?.length && !response.agenda && answer.startsWith(NO_EVIDENCE),
          agenda: providerFailed ? undefined : response.agenda,
        }])
      }
    } catch {
      if (/\b(reserv\w*|asign\w*|agend\w*|confirm\w*|sacar|sacame)\b/.test(clean)) {
        setMessages(current => [...current, {
          id: createMessageId(), role: 'assistant', actions: [ACTIONS['/mis-turnos']],
          text: 'No pude verificar el resultado. Revisa Mis turnos antes de volver a reservar.',
        }])
        return
      }
      const ownTurnQuestion = preguntaTurnoPropio(text)
      const isSchedule = preguntaHorarioODisponibilidad(text)
      setMessages(current => [...current, {
        id: createMessageId(),
        role: 'assistant',
        text: ownTurnQuestion
          ? 'No pude consultar tus turnos en este momento. No compartas tus datos personales por el chat; podés revisar el listado de tu cuenta.'
          : isSchedule
            ? 'No pude conectar con el asistente y no puedo confirmar horarios ni disponibilidad sin una fuente vigente aprobada. Podés revisar tus turnos registrados o comunicarte con recepción.'
            : 'No pude conectar con el asistente y no voy a inventar una respuesta. Probá de nuevo más tarde o usá las opciones de tu cuenta.',
        actions: isStaff ? [ACTIONS['/turnos'], ACTIONS['/odontologos']] : [ACTIONS['/mis-turnos'], ACTIONS['/mi-odontograma']],
      }])
    } finally {
      setLoading(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await sendQuestion(question)
  }

  async function handleIngestKnowledge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session?.token || !docSource.trim() || !docVersion.trim() || !docContent.trim()) return
    setIngesting(true)
    setIngestFeedback(null)
    try {
      await apiRequest<void>('/chatbot/knowledge', {
        method: 'POST',
        token: session.token,
        body: {
          source: docSource.trim(),
          version: docVersion.trim(),
          content: docContent.trim(),
        },
      })
      setIngestFeedback({
        type: 'ok',
        text: `Fuente oficial "${docSource.trim()}" (versión ${docVersion.trim()}) indexada correctamente en la base de conocimiento RAG.`,
      })
      setDocSource('')
      setDocContent('')
    } catch (failure) {
      setIngestFeedback({
        type: 'error',
        text: failure instanceof Error ? failure.message : 'No se pudo indexar el documento en la base de conocimiento.',
      })
    } finally {
      setIngesting(false)
    }
  }

  const headerConfig = ROLE_HEADER_CONFIG[resolvedRole]
  const roleSuggestions = SUGGESTIONS_BY_ROLE[resolvedRole]

  return (
    <div className={`mx-auto flex w-full max-w-4xl flex-col ${compact ? 'gap-2.5' : 'gap-4'}`}>
      {!compact && isStaff && (
        <header className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white/85 px-5 py-4 shadow-sm backdrop-blur-xl sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
                <NoviTooth size={25} />
              </span>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Novi IA · {headerConfig.eyebrow}</p>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{headerConfig.title}</h1>
            <p className="max-w-3xl text-[14px] leading-relaxed text-slate-600">
              {headerConfig.subtitle}
            </p>
          </div>
          <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Asistente activo
          </span>
        </header>
      )}

      <section
        ref={conversationRef}
        aria-label="Conversación"
        aria-live="polite"
        className={
          compact
            ? 'max-h-[360px] min-h-[220px] space-y-3.5 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/85 p-3.5 shadow-xs backdrop-blur-xl sm:max-h-[400px]'
            : 'max-h-[380px] min-h-[260px] space-y-4 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/85 p-4 shadow-sm backdrop-blur-xl sm:max-h-[400px] sm:space-y-5 sm:p-6'
        }
      >
        {messages.length > 0 && (
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
            <button
              type="button"
              onClick={() => setMessages([])}
              className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/90 bg-blue-50/90 px-3 py-1 text-xs font-semibold text-blue-900 transition hover:border-blue-300 hover:bg-blue-100"
              title="Volver a las opciones iniciales"
            >
              <RotateCcw size={12} className="text-blue-700" aria-hidden="true" />
              <span>Volver atrás / Ver opciones</span>
            </button>
            <span className="rounded-full bg-slate-100/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              {messages.length} mensaje{messages.length === 1 ? '' : 's'}
            </span>
          </div>
        )}

        {messages.length === 0 && (
          <div className={`space-y-3.5 rounded-2xl border border-blue-100/90 bg-blue-50/70 ${compact ? 'p-3.5' : 'p-5'}`}>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
                <NoviTooth size={25} />
              </span>
              <p className="text-[14.5px] leading-[1.65] text-slate-800">{headerConfig.emptyPrompt}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {roleSuggestions.map(item => (
                <button
                  key={item}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendQuestion(item)}
                  className="rounded-full border border-blue-200/90 bg-white/95 px-3.5 py-1.5 text-left text-xs font-medium text-slate-800 shadow-2xs transition duration-150 hover:-translate-y-0.5 hover:border-blue-400 hover:bg-blue-50/80 hover:text-blue-950 hover:shadow-xs disabled:opacity-50"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(message => (
          <article
            key={message.id}
            className={
              message.role === 'user'
                ? 'ml-auto max-w-[85%] rounded-2xl rounded-br-md border border-blue-600 bg-blue-700 px-4 py-3 text-white shadow-xs sm:max-w-[75%]'
                : 'max-w-[96%] rounded-2xl rounded-tl-md border border-blue-100/90 bg-blue-50/90 px-4 py-3.5 text-slate-900 shadow-xs sm:max-w-3xl sm:px-5 sm:py-4'
            }
          >
            {message.role === 'user' ? (
              <p className="whitespace-pre-wrap text-[15px] leading-[1.6]">{message.text}</p>
            ) : (
              <>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-2xs">
                      <NoviTooth size={25} />
                    </span>
                    <span className="text-xs font-semibold tracking-tight text-slate-700">Novi IA</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyMessage(message.id, message.text)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-white/80 hover:text-slate-800"
                    title="Copiar respuesta"
                  >
                    {copiedMessageId === message.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span className="text-emerald-700">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>

                <ChatMarkdown content={message.text} compact={compact} />
                {message.visual && session && <VisualGuide topic={message.visual} open={!!message.showVisual} token={session.token} />}
              </>
            )}

            {message.noEvidence && (
              <p className="mt-3 inline-flex items-center rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-xs font-semibold text-amber-900">
                Sin evidencia suficiente en las fuentes.
              </p>
            )}

            {message.agenda && session && (
              <ChatbotAgendaCard
                agenda={message.agenda}
                token={session.token}
                compact={compact}
                onBooked={handleAgendaBooked}
              />
            )}

            {message.role === 'assistant' && (
              <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-blue-200/50 pt-2.5">
                {!!message.actions?.length && message.actions.map(action => (
                  <Link
                    key={action.to}
                    to={action.to}
                    className="inline-flex min-h-8 items-center rounded-full border border-blue-200/90 bg-white/95 px-3 py-1 text-xs font-semibold text-blue-900 shadow-2xs transition hover:border-blue-400 hover:bg-blue-50"
                  >
                    {action.label}
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
                >
                  <RotateCcw size={12} className="text-blue-600" aria-hidden="true" />
                  <span>Ver opciones nuevamente</span>
                </button>
              </div>
            )}

            {!!message.citations?.length && (
              <details className="mt-3 border-t border-blue-200/60 pt-2.5 text-xs text-slate-700">
                <summary className="inline-flex cursor-pointer select-none items-center gap-1.5 font-semibold text-blue-700 transition hover:text-blue-900">
                  <ShieldCheck size={14} className="text-blue-600" aria-hidden="true" />
                  <span>Fuentes oficiales consultadas ({message.citations.length})</span>
                </summary>
                <ul className="mt-2 space-y-2 rounded-xl border border-blue-100/90 bg-white/85 p-3 shadow-2xs">
                  {message.citations.map((citation, index) => (
                    <li key={citation.id || String(index)} className="border-b border-slate-100 pb-2 last:border-none last:pb-0">
                      <span className="font-semibold text-slate-800">{citation.documento} · versión {citation.version}</span>
                      <details className="mt-1 text-slate-600">
                        <summary className="cursor-pointer text-[0.75rem] font-medium text-blue-600 hover:underline">Ver fragmento citado</summary>
                        <p className="mt-1.5 whitespace-pre-line rounded-lg border border-slate-100 bg-slate-50/80 p-2.5 leading-relaxed text-slate-700">
                          {cleanCitationSnippet(citation.fragmento)}
                        </p>
                      </details>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </article>
        ))}

        {loading && (
          <div
            role="status"
            className="flex max-w-xs items-center gap-3 rounded-2xl rounded-tl-md border border-blue-100/90 bg-blue-50/90 px-4 py-3 text-slate-700 shadow-2xs"
          >
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white">
              <NoviTooth size={25} />
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-medium text-slate-700">Pensando</span>
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:-0.24s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:-0.12s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce" />
              </span>
            </div>
          </div>
        )}
      </section>

      <form
        onSubmit={submit}
        className="flex items-end gap-2 rounded-2xl border border-slate-300/90 bg-white/95 p-1.5 pl-3.5 shadow-sm transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20"
      >
        <label className="sr-only" htmlFor="chat-question">Tu pregunta</label>
        <textarea
          id="chat-question"
          ref={composerRef}
          rows={1}
          maxLength={1000}
          value={question}
          onChange={event => setQuestion(event.target.value)}
          onKeyDown={handleComposerKeyDown}
          placeholder="Escribe tu pregunta…"
          disabled={loading}
          className="max-h-32 min-h-[40px] min-w-0 flex-1 resize-none border-0 bg-transparent py-2 text-[15px] leading-6 text-slate-900 placeholder:text-slate-400 outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          aria-label="Enviar"
          disabled={loading || !question.trim()}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 text-[14px] font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>Enviar</span>
          <SendHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      {!isStaff && <VoiceMessage disabled={loading} onSend={value => void sendQuestion(value, true)} />}

      {!compact && resolvedRole === 'ADMINISTRADOR' && (
        <>
          <section
            aria-label="Cargar Fuente Oficial a la Base de Conocimiento (RAG)"
            className="rounded-2xl border border-blue-200/80 bg-white/90 p-4 shadow-xs backdrop-blur-xl space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BookPlus className="h-4 w-4 text-blue-700" />
                  Cargar Fuente Oficial a la Base de Conocimiento (RAG)
                </h2>
                <p className="text-xs text-slate-600">
                  Indexá o actualizá documentos verificados (horarios, obras sociales, protocolos clínicos) para las respuestas del asistente.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {KNOWLEDGE_TEMPLATES.map(tpl => (
                  <button
                    key={tpl.source}
                    type="button"
                    onClick={() => {
                      setDocSource(tpl.source)
                      setDocVersion(tpl.version)
                      setDocContent(tpl.content)
                    }}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    Plantilla: {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            {ingestFeedback && (
              <div
                role={ingestFeedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  ingestFeedback.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {ingestFeedback.text}
              </div>
            )}

            <form onSubmit={handleIngestKnowledge} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="rag-source" className="block text-xs font-bold text-slate-700 mb-1">
                  Identificador de fuente (ej. horarios-clinica.md)
                </label>
                <input
                  id="rag-source"
                  required
                  value={docSource}
                  onChange={e => setDocSource(e.target.value)}
                  placeholder="horarios-clinica.md"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="rag-version" className="block text-xs font-bold text-slate-700 mb-1">
                  Versión
                </label>
                <input
                  id="rag-version"
                  required
                  value={docVersion}
                  onChange={e => setDocVersion(e.target.value)}
                  placeholder="1.0"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="rag-content" className="block text-xs font-bold text-slate-700 mb-1">
                  Contenido oficial (Markdown con secciones ##)
                </label>
                <textarea
                  id="rag-content"
                  required
                  rows={4}
                  value={docContent}
                  onChange={e => setDocContent(e.target.value)}
                  placeholder="## Horarios de atención&#10;Lunes a viernes de 09:00 a 18:00 hs."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={ingesting || !docSource.trim() || !docVersion.trim() || !docContent.trim()}
                  className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {ingesting ? 'Indexando fuente…' : 'Indexar documento en RAG'}
                </button>
              </div>
            </form>
          </section>

          <details className="group rounded-2xl border border-slate-200/80 bg-white/80 p-4 text-xs text-slate-600 shadow-2xs backdrop-blur-xl transition-all">
            <summary className="flex cursor-pointer list-none items-center justify-between font-bold text-slate-800 text-sm">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-blue-600" />
                <span>Ficha Técnica y Arquitectura RAG</span>
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                  Spring AI
                </span>
              </div>
              <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
            </summary>

            <div className="mt-3 grid grid-cols-1 gap-4 border-t border-slate-200/70 pt-3 md:grid-cols-2">
              <div>
                <p className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                  <Sparkles className="h-3 w-3 text-amber-500" /> Stack Tecnológico:
                </p>
                <ul className="list-inside list-disc space-y-1 text-slate-600">
                  <li><strong>Backend:</strong> Spring Boot 3.5.6 + Google Gemini / Spring AI (VectorStore + RAG).</li>
                  <li><strong>Fuentes controladas:</strong> documentos aprobados e indexados como referencia para consultas de la clínica.</li>
                  <li><strong>Endpoints REST:</strong> <code>POST /api/chatbot/ask</code> y <code>POST /api/chatbot/knowledge</code>.</li>
                </ul>
              </div>
              <div>
                <p className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                  <ShieldCheck className="h-3 w-3 text-emerald-600" /> Seguridad y Privacidad:
                </p>
                <ul className="list-inside list-disc space-y-1 text-slate-600">
                  <li>Consultas de turnos propios aisladas en <code>GET /api/portal-paciente/turnos</code>.</li>
                  <li>Respuestas verificables con citas documentales sin inventar horarios, precios ni consejos médicos.</li>
                  <li>Respaldo local para saludos y navegación cuando el proveedor de IA no está configurado.</li>
                </ul>
              </div>
            </div>
          </details>
        </>
      )}
    </div>
  )
}

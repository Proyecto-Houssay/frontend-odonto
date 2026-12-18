import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarCheck, ClipboardList, Eye, EyeOff, LoaderCircle, MoonStar, ShieldCheck, Sun } from 'lucide-react'
import { ApiError, apiRequest } from '../lib/api'
import { useAuth } from '../auth/useAuth'
import { useTheme } from '../lib/useTheme'
import { NovadentBrand } from '../components/brand/NovadentBrand'

type AccessMode = 'login' | 'register' | 'forgot' | 'reset' | 'reset-success'

type RegistrationResponse = { emailSent: boolean; message: string }
type PasswordResetResponse = { message: string; emailConfigured: boolean }

const CLINICAL_HIGHLIGHTS = [
  {
    icon: CalendarCheck,
    title: 'Agenda y turnos en tiempo real',
    description: 'Disponibilidad por especialista, confirmaciones claras y recordatorios activos.',
  },
  {
    icon: ClipboardList,
    title: 'Odontograma e historia clínica',
    description: 'Seguimiento detallado por pieza dental, tratamientos y evoluciones en un solo lugar.',
  },
  {
    icon: ShieldCheck,
    title: 'Portal del paciente integrado',
    description: 'Acceso seguro a turnos, reportes de síntomas y acompañamiento entre consultas.',
  },
] as const

export function LoginPage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('token'))
  const [mode, setMode] = useState<AccessMode>(() => (resetToken ? 'reset' : 'login'))
  const [usernameOrEmail, setUsernameOrEmail] = useState('')
  const [username, setUsername] = useState('')
  const [nombre, setNombre] = useState('')
  const [apellido, setApellido] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repeatPassword, setRepeatPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function switchMode(nextMode: AccessMode) {
    setMode(nextMode)
    setError('')
    setNotice('')
    setPassword('')
    setRepeatPassword('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      if (mode === 'login') {
        await login(usernameOrEmail.trim(), password)
        navigate('/', { replace: true })
      } else if (mode === 'register') {
        if (password !== repeatPassword) {
          throw new Error('Las contraseñas no coinciden.')
        }
        const response = await apiRequest<RegistrationResponse>('/auth/register', {
          method: 'POST',
          body: {
            username: username.trim(),
            nombre: nombre.trim(),
            apellido: apellido.trim(),
            email: email.trim(),
            password,
          },
        })
        switchMode('login')
        setNotice(response.message)
        setUsernameOrEmail(username.trim())
      } else if (mode === 'forgot') {
        const response = await apiRequest<PasswordResetResponse>('/auth/password-reset/request', {
          method: 'POST',
          body: { email: email.trim() },
        })
        setNotice(response.message)
        if (!response.emailConfigured) {
          setNotice(`${response.message} El envío de correos no está configurado en este entorno.`)
        }
      } else if (mode === 'reset') {
        if (password !== repeatPassword) {
          throw new Error('Las contraseñas no coinciden.')
        }
        if (!resetToken) {
          throw new Error('El enlace no contiene un token de recuperación. Solicitá uno nuevo.')
        }
        await apiRequest<void>('/auth/password-reset/confirm', {
          method: 'POST',
          body: { token: resetToken, newPassword: password },
        })
        window.history.replaceState({}, '', '/')
        setResetToken(null)
        setMode('reset-success')
        setNotice('La contraseña se actualizó. Ya podés iniciar sesión.')
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        setError('Usuario o contraseña incorrectos.')
      } else {
        setError(failure instanceof Error ? failure.message : 'No se pudo completar la solicitud.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const heading =
    mode === 'register'
      ? 'Crear cuenta de paciente'
      : mode === 'forgot'
        ? 'Recuperar contraseña'
        : mode === 'reset'
          ? 'Restablecer contraseña'
          : mode === 'reset-success'
            ? 'Contraseña actualizada'
            : 'Ingresar a Novadent'

  const { theme, toggleTheme } = useTheme()

  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center bg-slate-950 px-4 py-8 sm:px-8 lg:px-12 xl:px-20">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        className={`fixed right-4 top-4 z-20 inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-sm backdrop-blur-md transition ${
          theme === 'dark'
            ? 'border-white/20 bg-slate-900/80 text-white hover:bg-slate-800/90'
            : 'border-slate-300 bg-white/95 text-slate-800 hover:bg-slate-100'
        }`}
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4 text-amber-300" />
        ) : (
          <MoonStar className="h-4 w-4 text-slate-800" />
        )}
        <span>{theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}</span>
      </button>
      <img
        src="/images/novadent-consultorio.png"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[34%_center] lg:object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-slate-950/60 lg:bg-linear-to-r lg:from-slate-950/85 lg:via-slate-950/55 lg:to-slate-950/65"
      />

      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_minmax(0,470px)] xl:gap-16">
        {/* Editorial clinical showcase on desktop */}
        <div className="dark-hero hidden flex-col justify-between space-y-8 py-4 text-white lg:flex">
          <div className="space-y-5">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-blue-100 backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              Plataforma clínica odontológica
            </span>
            <p className="max-w-xl font-[var(--font-display)] text-4xl font-extrabold leading-[1.12] tracking-tight text-white xl:text-[2.75rem]">
              Atención odontológica organizada, clara y trazable.
            </p>
            <p className="max-w-lg text-base leading-relaxed text-slate-200">
              Un entorno diseñado para profesionales, recepción y pacientes de NovaDent con foco en la precisión clínica y la continuidad del cuidado.
            </p>
          </div>

          <ul className="grid gap-3.5">
            {CLINICAL_HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
              <li
                key={title}
                className="flex items-start gap-3.5 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/25 text-blue-100 ring-1 ring-white/20">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-200">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Elevated authentication card */}
        <section
          className={`mx-auto w-full max-w-md rounded-3xl border p-7 shadow-2xl shadow-slate-950/35 backdrop-blur-xl sm:p-9 lg:mx-0 lg:max-w-none ${
            theme === 'dark'
              ? 'border-slate-700/80 bg-slate-900/95 text-slate-100'
              : 'border-white/80 bg-white/95 text-slate-950'
          }`}
        >
          <div className={`mb-6 border-b pb-5 ${theme === 'dark' ? 'border-slate-800' : 'border-slate-200'}`}>
            <NovadentBrand compact />
          </div>

          <div className="mb-6">
            <h1 className={`text-2xl font-extrabold tracking-tight ${theme === 'dark' ? 'text-white' : 'text-slate-950'}`}>{heading}</h1>
            {mode !== 'reset-success' && (
              <p className={`mt-1.5 text-sm leading-relaxed ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
                {mode === 'login' && 'Ingresá con tus credenciales para acceder a tu espacio clínico.'}
                {mode === 'register' && 'Creá tu cuenta de paciente para gestionar turnos y consultar al asistente de NovaDent.'}
                {mode === 'forgot' && 'Ingresá el correo asociado a tu cuenta. Si corresponde, te enviaremos un enlace de recuperación.'}
                {mode === 'reset' && 'Elegí una contraseña nueva para recuperar el acceso a tu cuenta.'}
              </p>
            )}
          </div>

          {mode === 'reset-success' ? (
            <div className="space-y-5">
              <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-900">
                {notice}
              </p>
              <button
                className="min-h-11 w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700"
                onClick={() => switchMode('login')}
                type="button"
              >
                Volver a iniciar sesión
              </button>
            </div>
          ) : (
            <>
              <form className="space-y-4" onSubmit={handleSubmit}>
                {mode === 'register' ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-sm font-semibold text-slate-700">
                        Nombre
                        <input
                          autoComplete="given-name"
                          className={inputClass}
                          maxLength={100}
                          required
                          value={nombre}
                          onChange={event => setNombre(event.target.value)}
                        />
                      </label>
                      <label className="block text-sm font-semibold text-slate-700">
                        Apellido
                        <input
                          autoComplete="family-name"
                          className={inputClass}
                          maxLength={100}
                          required
                          value={apellido}
                          onChange={event => setApellido(event.target.value)}
                        />
                      </label>
                    </div>
                    <label className="block text-sm font-semibold text-slate-700">
                      Nombre de usuario
                      <input
                        autoComplete="username"
                        className={inputClass}
                        maxLength={50}
                        required
                        value={username}
                        onChange={event => setUsername(event.target.value)}
                      />
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">
                      Correo electrónico
                      <input
                        autoComplete="email"
                        className={inputClass}
                        maxLength={254}
                        required
                        type="email"
                        value={email}
                        onChange={event => setEmail(event.target.value)}
                      />
                    </label>
                    <PasswordInput label="Contraseña" autoComplete="new-password" value={password} onChange={setPassword} />
                    <PasswordInput label="Repetir contraseña" autoComplete="new-password" value={repeatPassword} onChange={setRepeatPassword} />
                  </>
                ) : null}

                {mode === 'login' ? (
                  <>
                    <label className="block text-sm font-semibold text-slate-700">
                      Usuario o correo electrónico
                      <input
                        autoComplete="username"
                        className={inputClass}
                        required
                        value={usernameOrEmail}
                        onChange={event => setUsernameOrEmail(event.target.value)}
                      />
                    </label>
                    <PasswordInput label="Contraseña" autoComplete="current-password" value={password} onChange={setPassword} />
                  </>
                ) : null}

                {mode === 'forgot' ? (
                  <label className="block text-sm font-semibold text-slate-700">
                    Correo electrónico
                    <input
                      autoComplete="email"
                      className={inputClass}
                      required
                      type="email"
                      value={email}
                      onChange={event => setEmail(event.target.value)}
                    />
                  </label>
                ) : null}

                {mode === 'reset' ? (
                  <>
                    <PasswordInput label="Nueva contraseña" autoComplete="new-password" value={password} onChange={setPassword} />
                    <PasswordInput label="Repetir contraseña" autoComplete="new-password" value={repeatPassword} onChange={setRepeatPassword} />
                  </>
                ) : null}

                {error ? (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-800">
                    {error}
                  </p>
                ) : null}
                {notice ? (
                  <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-sm font-medium text-slate-800">
                    {notice}
                  </p>
                ) : null}

                <button
                  className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
                  disabled={submitting}
                  type="submit"
                >
                  {submitting ? (
                    <>
                      <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                      Procesando…
                    </>
                  ) : mode === 'login' ? (
                    'Ingresar'
                  ) : mode === 'register' ? (
                    'Crear cuenta'
                  ) : mode === 'forgot' ? (
                    'Enviar enlace de recuperación'
                  ) : (
                    'Guardar nueva contraseña'
                  )}
                </button>
              </form>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-sm">
                {mode === 'login' ? (
                  <>
                    <button
                      className="font-semibold text-blue-700 transition-colors hover:text-blue-800 hover:underline"
                      onClick={() => switchMode('forgot')}
                      type="button"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                    <button
                      className="font-semibold text-blue-700 transition-colors hover:text-blue-800 hover:underline"
                      onClick={() => switchMode('register')}
                      type="button"
                    >
                      Crear una cuenta
                    </button>
                  </>
                ) : null}
                {mode === 'register' ? (
                  <button
                    className="font-semibold text-blue-700 transition-colors hover:text-blue-800 hover:underline"
                    onClick={() => switchMode('login')}
                    type="button"
                  >
                    Ya tengo cuenta · Iniciar sesión
                  </button>
                ) : null}
                {mode === 'forgot' || mode === 'reset' ? (
                  <button
                    className="font-semibold text-blue-700 transition-colors hover:text-blue-800 hover:underline"
                    onClick={() => switchMode('login')}
                    type="button"
                  >
                    Volver a iniciar sesión
                  </button>
                ) : null}
              </div>
            </>
          )}

          <p className="mt-6 text-center text-xs font-medium text-slate-500">
            NovaDent · Plataforma clínica odontológica
          </p>
        </section>
      </div>
    </main>
  )
}

const inputClass =
  'mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20'

function PasswordInput({
  label,
  autoComplete,
  value,
  onChange,
}: {
  label: string
  autoComplete: string
  value: string
  onChange: (value: string) => void
}) {
  const [showPassword, setShowPassword] = useState(false)

  return (
    <label className="block text-sm font-semibold text-slate-700">
      {label}
      <div className="relative mt-1.5">
        <input
          autoComplete={autoComplete}
          className="block min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-11 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20"
          minLength={6}
          required
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={event => onChange(event.target.value)}
        />
        <button
          type="button"
          onClick={() => setShowPassword(prev => !prev)}
          className="absolute inset-y-1.5 right-1.5 flex items-center justify-center rounded-lg px-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
          title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
        >
          {showPassword ? (
            <EyeOff aria-hidden="true" className="h-[18px] w-[18px]" />
          ) : (
            <Eye aria-hidden="true" className="h-[18px] w-[18px]" />
          )}
        </button>
      </div>
    </label>
  )
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { PortalPaciente } from './PortalPaciente'

const response = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => typeof body === 'string' ? body : JSON.stringify(body),
}) as Response

function renderPortal(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><PortalPaciente token="patient-token" onLogout={() => {}} /></MemoryRouter>)
}

describe('PortalPaciente', () => {
  const fetchMock = vi.fn()
  beforeEach(() => { fetchMock.mockReset().mockResolvedValue(response([])); vi.stubGlobal('fetch', fetchMock); localStorage.clear(); delete document.documentElement.dataset.theme })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); localStorage.clear(); delete document.documentElement.dataset.theme })

  it('shows phone destinations and dismisses the sheet on navigation and close', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    const proto = HTMLDialogElement.prototype
    const original = Object.getOwnPropertyDescriptors(proto)
    Object.defineProperties(proto, {
      showModal: { configurable: true, value() { this.open = true } },
      close: { configurable: true, value() { this.open = false } },
    })
    try {
      fetchMock.mockReturnValue(new Promise(() => {}))
      renderPortal('/mi-odontograma')
      const nav = screen.getByRole('navigation', { name: 'Navegación del paciente' })
      expect(Array.from(nav.querySelectorAll('a'), a => a.textContent)).toEqual(['Inicio', 'Turnos', 'Odontograma'])
      expect(nav.querySelector('[aria-current="page"]')).toHaveTextContent('Odontograma')
      const more = screen.getByRole('button', { name: 'Más' })
      fireEvent.click(more)
      const sheet = screen.getByRole('dialog', { name: 'Más opciones' })
      expect(sheet.querySelectorAll('a')).toHaveLength(7)
      fireEvent.keyDown(sheet, { key: 'Escape' })
      expect(screen.getByText('Recorrido guiado')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }))
      expect(sheet).not.toHaveAttribute('open')
      fireEvent.click(more)
      fireEvent.click(screen.getByRole('link', { name: 'Mis datos' }))
      expect(sheet).not.toHaveAttribute('open')
      expect(more).toHaveAttribute('data-active', 'true')
    } finally {
      Reflect.deleteProperty(proto, 'showModal')
      Reflect.deleteProperty(proto, 'close')
      Object.defineProperties(proto, original)
    }
  })

  it('bounds mobile navigation while the odontogram is loading', () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    renderPortal('/mi-odontograma')
    const nav = screen.getByRole('navigation', { name: 'Navegación del paciente' })
    expect(nav.closest('aside')?.parentElement).toHaveClass('grid-cols-1')
    expect(nav).toHaveClass('overflow-x-auto')
    fireEvent.click(screen.getByRole('button', { name: 'Expandir menú del paciente' }))
    expect(screen.getByRole('link', { name: 'Mi odontograma' })).toHaveClass('whitespace-normal')
  })

  it('uses a distinct page title for each patient section', async () => {
    fetchMock.mockImplementation((path: string) => Promise.resolve(response(path.endsWith('/perfil')
      ? { id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }
      : [])))
    renderPortal()

    expect(await screen.findByRole('heading', { level: 1, name: 'Inicio' })).not.toBeNull()
    expect(screen.getByRole('navigation', { name: 'Navegación del paciente' })).toHaveAttribute('data-tour', 'patient-navigation')
    expect(screen.getByRole('main').style.backgroundImage).toContain('/images/novadent-consultorio.png')
    fireEvent.click(screen.getByRole('link', { name: 'Mis turnos' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Tus turnos' })).not.toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Mis tratamientos' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Tus tratamientos' })).not.toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Mis reportes' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Tus reportes' })).not.toBeNull()
  })

  const missing = () => response({ code: 'PATIENT_PROFILE_MISSING' }, 404)
  const own = { id: 7, nombre: 'Demo', apellido: 'Paciente', dni: '12345678' }

  it.each([403, 404, 409, 503])('does not offer creation for an unspecified %i', async status => {
    fetchMock.mockResolvedValueOnce(response({ error: 'Unknown' }, status))
      .mockResolvedValueOnce(missing())
    renderPortal()
    const retry = await screen.findByRole('button', { name: 'Volver a consultar' })
    expect(screen.queryByLabelText('DNI')).toBeNull()
    fireEvent.click(retry)
    expect(await screen.findByLabelText('DNI')).toBeInTheDocument()
  })

  async function submitConflict(recheck: Response) {
    fetchMock.mockResolvedValueOnce(missing()).mockResolvedValueOnce(response({ error: 'Conflict' }, 409)).mockResolvedValueOnce(recheck)
    renderPortal()
    fireEvent.change(await screen.findByLabelText('DNI'), { target: { value: '12345679' } })
    fireEvent.change(screen.getByLabelText('Fecha de nacimiento'), { target: { value: '2000-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear mi ficha' }))
  }

  it('recovers the authenticated profile after a creation race', async () => {
    await submitConflict(response(own))
    fetchMock.mockImplementation(() => Promise.resolve(response([])))
    expect(await screen.findByText('Demo Paciente')).toBeInTheDocument()
    expect(screen.queryByLabelText('DNI')).toBeNull()
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: 'GET', headers: { Authorization: 'Bearer patient-token' } })
  })

  it('blocks creation when the conflict recheck fails', async () => {
    await submitConflict(response({}, 503))
    expect(await screen.findByRole('button', { name: 'Volver a consultar' })).toBeInTheDocument()
    expect(screen.queryByLabelText('DNI')).toBeNull()
  })
  it('keeps conflict guidance across navigation and lets the patient fix a typo', async () => {
    await submitConflict(missing())
    expect(await screen.findByText(/verificar tu identidad/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Mis turnos' }))
    expect(screen.queryByText('Conflict')).toBeNull()
    expect(screen.getByRole('button', { name: 'Crear mi ficha' })).toBeDisabled()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    fireEvent.change(screen.getByLabelText('DNI'), { target: { value: own.dni } })
    expect(screen.getByRole('button', { name: 'Crear mi ficha' })).toBeEnabled()
  })
  it('creates a patient profile before accepting a self-reported observation', async () => {
    fetchMock.mockResolvedValueOnce(response({ code: 'PATIENT_PROFILE_MISSING' }, 404))
      .mockResolvedValueOnce(response({ id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }, 201))
      .mockResolvedValueOnce(response([])) // Booking doctors
      .mockResolvedValueOnce(response({ id: 1, pacienteId: 7, pieza: 11, dolor: 3, sintomas: 'Molestia', estado: 'PENDIENTE' }, 201))
      .mockResolvedValueOnce(response([{ id: 1, pacienteId: 7, pieza: 11, dolor: 3, sintomas: 'Molestia', estado: 'PENDIENTE', fotoDisponible: false }]))

    renderPortal()
    fireEvent.change(await screen.findByLabelText('DNI'), { target: { value: '44239570' } })
    fireEvent.change(screen.getByLabelText('Fecha de nacimiento'), { target: { value: '2004-08-11' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear mi ficha' }))

    fireEvent.change(await screen.findByLabelText('Pieza dental'), { target: { value: '11' } })
    fireEvent.change(screen.getByLabelText('Síntomas'), { target: { value: 'Molestia' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/portal-paciente/reportes', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer patient-token' }),
      body: expect.stringContaining('"pieza":11'),
    })))
    expect(await screen.findByText('Reporte enviado. Un odontólogo debe revisarlo; esto no es un diagnóstico.')).not.toBeNull()
  })

  it('offers an obvious photo picker while preserving the native file input', async () => {
    fetchMock.mockResolvedValueOnce(response({ id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }))
      .mockResolvedValueOnce(response([]))

    renderPortal()

    const fileInput = await screen.findByLabelText('Foto opcional (PNG/JPEG, hasta 1 MB)')
    expect((fileInput as HTMLInputElement).type).toBe('file')
    expect(screen.getByText('Seleccionar foto')).not.toBeNull()
  })

  it('shows the real next appointment and navigates to distinct URL-backed views', async () => {
    const appointment = { id: 9, fecha: '2099-10-15', hora: '10:00:00', motivo: 'Control', estado: 'PROGRAMADO', odontologoNombre: 'Dra. Pérez' }
    const treatment = { id: 12, fecha: '2026-10-15', descripcion: 'Limpieza dental', estado: 'EN_CURSO' }
    const report = { id: 3, pacienteId: 7, pieza: 11, dolor: 3, sintomas: 'Molestia leve', estado: 'PENDIENTE' }
    fetchMock.mockImplementation((path: string) => {
      if (path.endsWith('/perfil')) return Promise.resolve(response({ id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }))
      if (path.endsWith('/reportes')) return Promise.resolve(response([report]))
      if (path.endsWith('/turnos')) return Promise.resolve(response([appointment]))
      if (path.endsWith('/tratamientos')) return Promise.resolve(response([treatment]))
      throw new Error(`Unexpected API path: ${path}`)
    })
    renderPortal()

    expect(await screen.findByRole('heading', { name: 'Próximo turno' })).not.toBeNull()
    expect(screen.getByText('Dra. Pérez')).not.toBeNull()
    expect(screen.getByTestId('patient-summary-grid').className).toContain('lg:grid-cols-[1fr_auto]')
    fireEvent.click(screen.getByRole('link', { name: 'Mis turnos' }))
    expect(await screen.findByRole('heading', { name: 'Mis turnos' })).not.toBeNull()
    expect(screen.getByText('Control')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Mis turnos' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByRole('button', { name: 'Diente 11' })).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Mis tratamientos' }))
    expect(await screen.findByRole('heading', { name: 'Mis tratamientos' })).not.toBeNull()
    expect(screen.getByText('Limpieza dental')).not.toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Mis reportes' }))
    expect(await screen.findByRole('heading', { name: 'Mis reportes' })).not.toBeNull()
    expect(screen.getByText('Molestia leve')).not.toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Mis datos' }))
    expect(await screen.findByRole('heading', { name: 'Mis datos' })).not.toBeNull()
    expect(screen.getByLabelText('Teléfono de contacto')).not.toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Mi seguimiento' }))
    expect(await screen.findByRole('heading', { name: 'Mi seguimiento dental' })).not.toBeNull()
    expect(screen.getByRole('heading', { name: 'Evolución de mis observaciones' })).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Diente 11' })).toBeNull()
  })

  it('shows honest empty states for appointments and treatments', async () => {
    fetchMock.mockImplementation((path: string) => {
      if (path.endsWith('/perfil')) return Promise.resolve(response({ id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }))
      return Promise.resolve(response([]))
    })
    renderPortal('/mis-turnos')
    expect(await screen.findByText('Todavía no tenés turnos registrados.')).not.toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Mis tratamientos' }))
    expect(await screen.findByText('Todavía no tenés tratamientos registrados.')).not.toBeNull()
  })

  it('provides a dedicated read-only clinical odontogram instead of the report form', async () => {
    fetchMock.mockImplementation((path: string) => {
      if (path.endsWith('/perfil')) return Promise.resolve(response({ id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }))
      if (path.endsWith('/odontograma')) return Promise.resolve(response({ registradoEn: null, piezas: [] }))
      return Promise.resolve(response([]))
    })
    renderPortal()
    fireEvent.click(await screen.findByRole('link', { name: 'Mi odontograma' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi odontograma' })).not.toBeNull()
    expect(await screen.findByText('Todavía no hay un odontograma profesional registrado para tu ficha.')).not.toBeNull()
    expect(screen.queryByLabelText('Síntomas')).toBeNull()
  })

  it('keeps DNI and email in My Data instead of exposing them on the home screen', async () => {
    fetchMock.mockImplementation((path: string) => Promise.resolve(response(path.endsWith('/perfil')
      ? { id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }
      : [])))
    renderPortal()

    await screen.findByRole('heading', { level: 1, name: 'Inicio' })
    expect(screen.queryByText('44239570')).toBeNull()
    expect(screen.queryByText('ana@example.com')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Diente / })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Resumen de hoy' })).not.toBeNull()

    fireEvent.click(screen.getByRole('link', { name: 'Mis datos' }))
    expect(await screen.findByText('44239570')).not.toBeNull()
    expect(screen.getByText('ana@example.com')).not.toBeNull()
  })

  it('offers a persistent accessible dark-mode toggle with orange/sky-blue theme styling and red logout button', async () => {
    fetchMock.mockImplementation((path: string) => Promise.resolve(response(path.endsWith('/perfil')
      ? { id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }
      : [])))
    renderPortal()

    const logoutBtn = await screen.findByRole('button', { name: /Cerrar sesión/i })
    expect(logoutBtn.className).toContain('bg-red-600')

    const toggle = await screen.findByRole('button', { name: 'Cambiar a modo oscuro' })
    expect(toggle.className).toContain('bg-white')
    fireEvent.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('novadent-theme')).toBe('dark')

    const lightToggle = screen.getByRole('button', { name: 'Cambiar a modo claro' })
    expect(lightToggle.className).toContain('bg-slate-900')
  })

  it('color-codes appointments in green (CONFIRMADO), orange (EN_ESPERA/PROGRAMADO), and red (RECHAZADO/CANCELADO)', async () => {
    const appointments = [
      { id: 1, fecha: '2099-10-15', hora: '09:00:00', motivo: 'Limpieza', estado: 'CONFIRMADO', odontologoNombre: 'Dra. Pérez' },
      { id: 2, fecha: '2099-10-16', hora: '10:30:00', motivo: 'Conducto', estado: 'EN_ESPERA', odontologoNombre: 'Dr. Gómez' },
      { id: 3, fecha: '2099-10-17', hora: '12:00:00', motivo: 'Extracción', estado: 'RECHAZADO', odontologoNombre: 'Dra. Paz' },
    ]
    fetchMock.mockImplementation((path: string) => {
      if (path.endsWith('/perfil')) return Promise.resolve(response({ id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }))
      if (path.endsWith('/turnos')) return Promise.resolve(response(appointments))
      return Promise.resolve(response([]))
    })

    renderPortal('/mis-turnos')
    const confirmedBadge = await screen.findByText('CONFIRMADO')
    const pendingBadge = screen.getByText('EN_ESPERA')
    const rejectedBadge = screen.getByText('RECHAZADO')

    expect(confirmedBadge.className).toContain('bg-emerald-600')
    expect(pendingBadge.className).toContain('bg-orange-500')
    expect(rejectedBadge.className).toContain('bg-red-600')
  })

  it('allows requesting a new appointment with dentist and schedule slot selection', async () => {
    const doctors = [
      { id: 1, nombre: 'Martino', apellido: 'Costigliolo', nombreCompleto: 'Martino Costigliolo', especialidad: 'Odontología General' },
    ]
    const slots = [
      { odontologoId: 1, odontologoNombre: 'Martino Costigliolo', especialidad: 'Odontología General', fecha: '2099-11-20', hora: '09:00:00', etiquetaFecha: 'hoy', etiquetaHora: '09:00' },
    ]
    fetchMock.mockImplementation((path: string, options?: { method?: string }) => {
      if (path.endsWith('/perfil')) return Promise.resolve(response({ id: 7, nombre: 'Ana', apellido: 'Nieto', dni: '44239570', email: 'ana@example.com' }))
      if (path.includes('/chatbot/doctores')) return Promise.resolve(response(doctors))
      if (path.includes('/chatbot/turnos/disponibles')) return Promise.resolve(response(slots))
      if (path.includes('/chatbot/turnos/reservar') && options?.method === 'POST') {
        return Promise.resolve(response({ mensaje: 'Turno confirmado correctamente.' }))
      }
      if (path.endsWith('/turnos')) return Promise.resolve(response([]))
      return Promise.resolve(response([]))
    })

    renderPortal('/mis-turnos')
    expect(await screen.findByRole('heading', { name: 'Mis turnos' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Solicitar nuevo turno/i }))

    expect(await screen.findByLabelText(/Odontólogo \/ Especialista/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Fecha del turno/i)).toBeInTheDocument()

    const slotBtn = await screen.findByRole('button', { name: '09:00 hs' })
    expect(slotBtn).toBeInTheDocument()
    fireEvent.click(slotBtn)

    fireEvent.click(screen.getByRole('button', { name: /Confirmar turno para las 09:00 hs/i }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/chatbot/turnos/reservar',
        expect.objectContaining({ method: 'POST' })
      )
    })
  })
})

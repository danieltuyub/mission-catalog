import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({
  listMyRequests: vi.fn(),
  requestImageUrl: vi.fn(),
  listMyPins: vi.fn(),
  submitPinEdit: vi.fn(),
  getPins: vi.fn(),
}))
vi.mock('../../services/pinRequests', () => ({ listMyRequests: svc.listMyRequests, requestImageUrl: svc.requestImageUrl, MAX_PENDING_REQUESTS: 5 }))
vi.mock('../../services/pinEdits', () => ({ listMyPins: svc.listMyPins, submitPinEdit: svc.submitPinEdit }))
vi.mock('../../services/pinService', () => ({ getPins: svc.getPins, pinImageUrl: (p: string) => `https://img/${p}` }))

import { getAuthSnapshot } from '../../services/authService'
import { getToast } from '../../services/toast'
import { SIGNED_OUT, SUBSCRIBER } from '../../test/auth'
import RequestsSection from './RequestsSection'

const request = (over: object) => ({
  id: 'r1',
  requested_by: 'sub-1',
  title: 'Pozo nuevo',
  description: 'Cerca de la escuela',
  lat: 14.6349,
  lng: -90.5069,
  image_path: null,
  status: 'pending',
  pin_id: null,
  remove_image: false,
  created_at: '2026-11-10T12:00:00Z',
  ...over,
})

const own = (over: object = {}) => ({
  id: 'p1',
  title: 'Casa Azul',
  description: 'Vieja',
  lat: 20.1,
  lng: -89.2,
  image_path: null,
  country: 'México',
  region: 'Yucatán',
  city: 'Mérida',
  languages: ['es'],
  kind: 'family',
  created_at: '2026-11-01T10:00:00Z',
  pending: null,
  ...over,
})

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SUBSCRIBER)
  svc.listMyRequests.mockReset().mockResolvedValue([])
  svc.listMyPins.mockReset().mockResolvedValue([])
  svc.requestImageUrl.mockReset().mockResolvedValue('https://signed/img.webp')
  svc.submitPinEdit.mockReset().mockResolvedValue(undefined)
  svc.getPins.mockReset().mockResolvedValue([])
})
afterEach(() => vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT))

describe('RequestsSection', () => {
  it('asks only for the user’s own requests and pins', async () => {
    render(<RequestsSection />)
    await screen.findByText(/Aún no has enviado/)
    expect(svc.listMyRequests).toHaveBeenCalledWith('sub-1')
    expect(svc.listMyPins).toHaveBeenCalled()
  })

  it('points to the map when there is nothing', async () => {
    render(<RequestsSection />)
    expect(await screen.findByRole('link', { name: 'Ir al mapa' })).toHaveAttribute('href', '#/mapa')
  })

  it('opens on the approved pins and counts each filter', async () => {
    svc.listMyPins.mockResolvedValue([own()])
    svc.listMyRequests.mockResolvedValue([request({}), request({ id: 'r2', title: 'Puente', status: 'rejected' }), request({ id: 'r3', title: 'Escuela', status: 'approved' })])
    render(<RequestsSection />)
    expect(await screen.findByText('Casa Azul')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Aprobados/ })).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: /Pendientes/ })).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: /Rechazados/ })).toHaveTextContent('1')
    // An approved request is the pin itself: it is not listed again.
    expect(screen.queryByText('Escuela')).not.toBeInTheDocument()
    expect(screen.queryByText('Pozo nuevo')).not.toBeInTheDocument()
  })

  it('opens on what waits when there are no approved pins yet', async () => {
    svc.listMyRequests.mockResolvedValue([request({})])
    render(<RequestsSection />)
    expect(await screen.findByText('Pozo nuevo')).toBeInTheDocument()
    expect(screen.getByText('Pendiente')).toBeInTheDocument()
  })

  it('says how many new pins wait, apart from the changes to a pin', async () => {
    svc.listMyPins.mockResolvedValue([own()])
    svc.listMyRequests.mockResolvedValue([request({}), request({ id: 'r2', title: 'Casa Verde', pin_id: 'p1' })])
    render(<RequestsSection />)
    await userEvent.click(await screen.findByRole('button', { name: /Pendientes/ }))
    expect(screen.getByText(/Pines nuevos pendientes: 1 de 5/)).toBeInTheDocument()
    expect(screen.getByText(/Cambio a un pin/)).toBeInTheDocument()
    expect(screen.getByText('Casa Verde')).toBeInTheDocument()
  })

  it('hides the rejected filter when there are none', async () => {
    svc.listMyPins.mockResolvedValue([own()])
    render(<RequestsSection />)
    await screen.findByText('Casa Azul')
    expect(screen.queryByRole('button', { name: /Rechazados/ })).not.toBeInTheDocument()
  })

  it('marks the pin with a change waiting', async () => {
    svc.listMyPins.mockResolvedValue([own({ pending: { id: 'r9' } })])
    render(<RequestsSection />)
    expect(await screen.findByText('Cambio pendiente de revisión')).toBeInTheDocument()
  })

  it('loads the private image only when the request has one', async () => {
    svc.listMyRequests.mockResolvedValue([request({ image_path: 'sub-1/a.webp' }), request({ id: 'r2' })])
    render(<RequestsSection />)
    await screen.findAllByText('Pozo nuevo')
    await waitFor(() => expect(svc.requestImageUrl).toHaveBeenCalledTimes(1))
    expect(svc.requestImageUrl).toHaveBeenCalledWith('sub-1/a.webp')
  })

  it('shows the error when they cannot be loaded', async () => {
    svc.listMyRequests.mockRejectedValue(new Error('No se pudieron cargar tus solicitudes. Inténtalo de nuevo.'))
    render(<RequestsSection />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar tus solicitudes')
  })

  it('still shows the requests when the pins cannot be read', async () => {
    svc.listMyPins.mockRejectedValue(new Error('x'))
    svc.listMyRequests.mockResolvedValue([request({})])
    render(<RequestsSection />)
    expect(await screen.findByText('Pozo nuevo')).toBeInTheDocument()
  })

  describe('proposing a change', () => {
    beforeEach(() => svc.listMyPins.mockResolvedValue([own()]))

    it('sends it, says so and moves to what waits', async () => {
      render(<RequestsSection />)
      await userEvent.click(await screen.findByRole('button', { name: 'Proponer cambio a Casa Azul' }))
      const form = await screen.findByRole('dialog', { name: 'Proponer cambios al pin' })
      const title = within(form).getByLabelText('Título')
      expect(title).toHaveValue('Casa Azul')
      await userEvent.clear(title)
      await userEvent.type(title, 'Casa Verde')
      svc.listMyRequests.mockResolvedValue([request({ pin_id: 'p1', title: 'Casa Verde' })])
      await userEvent.click(within(form).getByRole('button', { name: 'Enviar solicitud' }))
      await waitFor(() => expect(svc.submitPinEdit).toHaveBeenCalled())
      const [userId, pin, input, image, removeImage] = svc.submitPinEdit.mock.calls[0]
      expect(userId).toBe('sub-1')
      expect(pin).toMatchObject({ id: 'p1' })
      expect(input).toEqual({ title: 'Casa Verde', description: 'Vieja', country: 'México', region: 'Yucatán', city: 'Mérida', kind: 'family', languages: ['es'] })
      expect(image).toBeUndefined()
      expect(removeImage).toBeUndefined()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(getToast()?.message).toBe('Cambio enviado para revisión')
      expect(await screen.findByText('Casa Verde')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Pendientes/ })).toHaveAttribute('aria-pressed', 'true')
    })

    it('keeps the form open and says why when it cannot be sent', async () => {
      svc.submitPinEdit.mockRejectedValue(new Error('No hay cambios que enviar.'))
      render(<RequestsSection />)
      await userEvent.click(await screen.findByRole('button', { name: 'Proponer cambio a Casa Azul' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Enviar solicitud' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('No hay cambios que enviar.')
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
  })
})

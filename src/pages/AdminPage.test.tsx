import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ countPendingRequests: vi.fn() }))
vi.mock('../services/pinRequests', () => ({
  countPendingRequests: svc.countPendingRequests,
  listRequestsPage: vi.fn().mockResolvedValue({ requests: [], total: 0 }),
  countReviewedRequests: vi.fn().mockResolvedValue(0),
  REVIEW_PAGE_SIZE: 10,
}))

const countPendingRoleRequests = vi.hoisted(() => vi.fn())
vi.mock('../services/roleRequests', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/roleRequests')>()),
  countPendingRoleRequests,
}))
const listPendingVerifications = vi.hoisted(() => vi.fn())
const countPendingProfilePins = vi.hoisted(() => vi.fn())
vi.mock('../services/profilePins', () => ({ countPendingProfilePins }))
vi.mock('../services/verifications', () => ({ listPendingVerifications, getProfileNames: vi.fn() }))
const listMyZones = vi.hoisted(() => vi.fn())
vi.mock('../services/zones', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/zones')>()),
  listMyZones,
}))
// The sections have their own tests: here only the shell.
vi.mock('./admin/HomeSection', () => ({ default: () => <p>sección inicio</p> }))
vi.mock('./admin/RequestsPanel', () => ({ default: () => <p>sección solicitudes</p> }))
vi.mock('./admin/UsersSection', () => ({ default: () => <p>sección usuarios</p> }))
vi.mock('./admin/ModerationSection', () => ({ default: () => <p>sección mensajes</p> }))

import { countUnreadContacts } from '../services/contactMessages'
import { getAuthSnapshot } from '../services/authService'
import { ADMIN, SIGNED_OUT, SUBSCRIBER } from '../test/auth'
import AdminPage from './AdminPage'

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
  svc.countPendingRequests.mockReset().mockResolvedValue(0)
  countPendingRoleRequests.mockReset().mockResolvedValue(0)
  listPendingVerifications.mockReset().mockResolvedValue([])
  countPendingProfilePins.mockReset().mockResolvedValue(0)
})
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
  window.location.hash = ''
})

describe('AdminPage', () => {
  it('goes to the home page from #/admin and from an unknown section', () => {
    window.location.hash = '#/admin'
    const { unmount } = render(<AdminPage />)
    expect(window.location.hash).toBe('#/admin/inicio')
    unmount()
    window.location.hash = '#/admin/nada'
    render(<AdminPage />)
    expect(window.location.hash).toBe('#/admin/inicio')
  })

  it('lists the fourteen sections and marks the current one', () => {
    window.location.hash = '#/admin/usuarios'
    render(<AdminPage />)
    const nav = screen.getByRole('navigation', { name: 'Administración' })
    expect(nav.querySelectorAll('a')).toHaveLength(14)
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Mensajes' })).toHaveAttribute('href', '#/admin/mensajes')
  })

  it('names beside the title the zones of who is limited to them', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue({ ...SUBSCRIBER, permissions: [], zones: { 'pins.write': ['MX'] } })
    listMyZones.mockResolvedValue([{ id: 'z1', nameEs: 'México', nameEn: 'Mexico' }])
    window.location.hash = '#/admin/inicio'
    render(<AdminPage />)
    expect(await screen.findByText('Tu zona: México')).toBeInTheDocument()
    expect(listMyZones).toHaveBeenCalledWith('sub-1')
  })

  it('badges the unread contact messages on their tab', async () => {
    vi.mocked(countUnreadContacts).mockResolvedValue(4)
    window.location.hash = '#/admin/usuarios'
    render(<AdminPage />)
    expect(await screen.findByLabelText('4 mensajes de contacto sin leer')).toBeInTheDocument()
  })

  it('counts only the profile pins for who only authorizes them', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue({ ...SUBSCRIBER, permissions: ['profiles.authorize_pin'] })
    countPendingProfilePins.mockResolvedValue(2)
    window.location.hash = '#/admin/solicitudes'
    render(<AdminPage />)
    expect(await screen.findByLabelText('2 pendientes')).toBeInTheDocument()
    expect(svc.countPendingRequests).not.toHaveBeenCalled()
  })

  it('badges the pending requests, of pins, profile pins and roles', async () => {
    svc.countPendingRequests.mockResolvedValue(3)
    countPendingProfilePins.mockResolvedValue(1)
    countPendingRoleRequests.mockResolvedValue(2)
    window.location.hash = '#/admin/solicitudes'
    render(<AdminPage />)
    expect(await screen.findByLabelText('6 pendientes')).toBeInTheDocument()
  })

  it('badges the profiles waiting for a verification, for validators', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue({ ...SUBSCRIBER, permissions: ['profiles.verify'] })
    listPendingVerifications.mockResolvedValue([{ userId: 'u1', subjects: ['testimony'] }])
    window.location.hash = '#/admin/inicio'
    render(<AdminPage />)
    expect(await screen.findByLabelText('1 ficha por validar')).toBeInTheDocument()
    expect(listPendingVerifications).toHaveBeenCalledWith('sub-1', false)
  })

  it('shows only the tabs the permissions open, and leaves the others', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue({ ...SUBSCRIBER, permissions: ['messages.moderate'] })
    window.location.hash = '#/admin/usuarios'
    render(<AdminPage />)
    expect(screen.queryByText('sección usuarios')).not.toBeInTheDocument()
    expect(window.location.hash).toBe('#/admin/inicio')
    const nav = await screen.findByRole('navigation', { name: 'Administración' })
    expect([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['#/admin/inicio', '#/admin/mensajes', '#/admin/contacto'])
    expect(countPendingRoleRequests).not.toHaveBeenCalled()
    expect(svc.countPendingRequests).not.toHaveBeenCalled()
  })
})

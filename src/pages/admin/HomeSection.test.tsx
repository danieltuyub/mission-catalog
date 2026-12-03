import { render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const listAuditLog = vi.hoisted(() => vi.fn())
vi.mock('../../services/auditLog', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/auditLog')>()),
  listAuditLog,
}))

const listOldestPending = vi.hoisted(() => vi.fn())
vi.mock('../../services/attention', () => ({ listOldestPending }))
const listProfilePins = vi.hoisted(() => vi.fn())
vi.mock('../../services/profilePins', () => ({ listProfilePins }))
vi.mock('../../services/userDirectory', () => ({
  listUserDirectory: vi.fn(async () => [{ id: 'u1', firstName: 'Ana', lastName: 'Paz', email: '', createsProjects: false }]),
}))
vi.mock('../../services/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/roles')>()),
  listRoles: vi.fn(async () => (await import('../../test/roles')).ROLES),
}))

import { getAuthSnapshot } from '../../services/authService'
import { ADMIN, SIGNED_OUT, SUBSCRIBER } from '../../test/auth'
import HomeSection from './HomeSection'

const entry = { id: 1, createdAt: new Date().toISOString(), actorId: 'u1', action: 'skill.created', entityLabel: 'Pintura' }

beforeEach(() => {
  listAuditLog.mockReset().mockResolvedValue({ entries: [entry], total: 1 })
  listOldestPending.mockReset().mockResolvedValue([])
  listProfilePins.mockReset().mockResolvedValue([])
})
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
})

describe('HomeSection', () => {
  it('shows admins what is waiting and what happened lately', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
    render(<HomeSection applications={0} pending={3} unverified={2} unreadContacts={1} />)
    expect(screen.getByRole('link', { name: /Solicitudes pendientes\s*3/ })).toHaveAttribute('href', '#/admin/solicitudes')
    expect(screen.getByRole('link', { name: /Contactos sin leer\s*1/ })).toHaveAttribute('href', '#/admin/contacto')
    expect(screen.getByRole('link', { name: /Fichas por validar\s*2/ })).toHaveAttribute('href', '#/admin/validaciones')
    expect(await screen.findByText(': Pintura')).toBeInTheDocument()
    expect(listAuditLog).toHaveBeenCalledWith({ page: 1, pageSize: 10 })
    expect(listOldestPending).toHaveBeenCalledWith(['pins', 'profilePins', 'roles', 'applications'])
  })

  it('groups the activity by day and says who did it', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
    render(<HomeSection applications={0} pending={0} unverified={0} unreadContacts={0} />)
    const today = within(await screen.findByRole('region', { name: 'Hoy' }))
    expect(await today.findByText(/Ana Paz/)).toBeInTheDocument()
  })

  it('links what waits longest and the hidden profile pins', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
    listOldestPending.mockResolvedValue([{ kind: 'profilePins', id: 'r1', title: 'Casa Paz', createdAt: '2026-11-01T12:00:00Z' }])
    listProfilePins.mockResolvedValue([
      { userId: 'u2', visible: false, pin: { id: 'p1', title: 'Pin oculto' } },
      { userId: 'u3', visible: true, pin: { id: 'p2', title: 'Pin visible' } },
    ])
    render(<HomeSection applications={0} pending={1} unverified={0} unreadContacts={0} />)
    expect(await screen.findByRole('link', { name: /Casa Paz/ })).toHaveAttribute('href', '#/admin/solicitudes?tipo=profilePins')
    expect(screen.getByRole('link', { name: 'Pin oculto' })).toHaveAttribute('href', '#/admin/usuarios/u2')
    expect(screen.queryByText('Pin visible')).not.toBeInTheDocument()
  })

  it('offers the shortcuts the permissions allow', () => {
    vi.mocked(getAuthSnapshot).mockReturnValue({ ...SUBSCRIBER, permissions: ['users.manage'] })
    render(<HomeSection applications={0} pending={null} unverified={null} unreadContacts={0} />)
    const shortcuts = within(screen.getByRole('list', { name: 'Accesos rápidos' }))
    expect(shortcuts.getAllByRole('link')).toHaveLength(1)
    expect(shortcuts.getByRole('link', { name: 'Nuevo usuario' })).toHaveAttribute('href', '#/admin/usuarios?nuevo')
  })

  it('shows only what the permissions open', () => {
    vi.mocked(getAuthSnapshot).mockReturnValue({ ...SUBSCRIBER, permissions: ['catalogs.manage'] })
    render(<HomeSection applications={0} pending={null} unverified={null} unreadContacts={0} />)
    expect(screen.getByText('Elige una sección en el menú.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(listAuditLog).not.toHaveBeenCalled()
  })
})

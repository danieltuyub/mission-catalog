import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ listRoleRequestsPage: vi.fn(), reviewRoleRequest: vi.fn() }))
vi.mock('../../services/roleRequests', () => ({
  ...svc,
  ROLE_PAGE_SIZE: 10,
  countPendingRoleRequests: vi.fn(async () => 1),
  countReviewedRoleRequests: vi.fn(async () => 0),
}))
vi.mock('../../services/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/roles')>()),
  listRoles: vi.fn(async () => (await import('../../test/roles')).ROLES),
}))
vi.mock('../../services/userDirectory', () => ({
  listUserDirectory: vi.fn(async () => [{ id: 'u1', firstName: 'Ana', lastName: 'Paz', email: '', createsProjects: false }]),
}))

const sendReply = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('../../services/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/messages')>()),
  sendReply,
}))

import { getAuthSnapshot } from '../../services/authService'
import { ADMIN, SIGNED_OUT } from '../../test/auth'
import RoleRequestsSection from './RoleRequestsSection'

const request = (userId: string) => ({ id: 'r1', userId, role: 'creator', message: 'Quiero publicar', status: 'pending', createdAt: '2026-11-20T10:00:00Z' })

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
  svc.listRoleRequestsPage.mockReset().mockResolvedValue({ requests: [request('u1')], total: 1 })
  svc.reviewRoleRequest.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
})

describe('RoleRequestsSection', () => {
  it('says who asks for what, and approves', async () => {
    render(<RoleRequestsSection />)
    expect(await screen.findByRole('heading', { name: 'Ana Paz solicita el rol Creador' })).toBeInTheDocument()
    expect(screen.getByText('Quiero publicar')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar' }))
    expect(svc.reviewRoleRequest).toHaveBeenCalledWith('r1', true)
  })

  it('opens the requester profile, remembering where the list was', async () => {
    const onOpenProfile = vi.fn()
    render(<RoleRequestsSection onOpenProfile={onOpenProfile} />)
    const link = await screen.findByRole('link', { name: 'Ver ficha' })
    expect(link).toHaveAttribute('href', '#/admin/solicitudes/u1')
    await userEvent.click(link)
    expect(onOpenProfile).toHaveBeenCalledOnce()
  })

  it('writes to the requester in a direct conversation', async () => {
    render(<RoleRequestsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar mensaje' }))
    const dialog = within(screen.getByRole('dialog'))
    await userEvent.type(dialog.getByLabelText('Mensaje'), ' ¿Qué publicarás? ')
    await userEvent.click(dialog.getByRole('button', { name: 'Enviar' }))
    expect(sendReply).toHaveBeenCalledWith({ otherId: 'u1', projectId: null, pinId: null }, '¿Qué publicarás?')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks before rejecting', async () => {
    render(<RoleRequestsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }))
    expect(svc.reviewRoleRequest).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, rechazar' }))
    expect(svc.reviewRoleRequest).toHaveBeenCalledWith('r1', false)
  })

  it('leaves your own request for another admin', async () => {
    svc.listRoleRequestsPage.mockResolvedValue({ requests: [request('admin-1')], total: 1 })
    render(<RoleRequestsSection />)
    expect(await screen.findByText(/otro administrador/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enviar mensaje' })).not.toBeInTheDocument()
  })
})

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

const chat = vi.hoisted(() => ({ listConversations: vi.fn(), listDirectThreads: vi.fn(), listThread: vi.fn(), sendReply: vi.fn(), markConversationRead: vi.fn() }))
vi.mock('../../services/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/messages')>()),
  ...chat,
}))
vi.mock('../../services/unreadMessages', () => ({ countUnreadMessages: async () => 0, subscribeToMessages: () => () => {} }))

import ChatDock from '../../components/ChatDock'
import { getAuthSnapshot } from '../../services/authService'
import { ADMIN, SIGNED_OUT } from '../../test/auth'
import RoleRequestsSection from './RoleRequestsSection'

const request = (userId: string) => ({ id: 'r1', userId, role: 'creator', message: 'Quiero publicar', status: 'pending', createdAt: '2026-11-20T10:00:00Z' })

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
  svc.listRoleRequestsPage.mockReset().mockResolvedValue({ requests: [request('u1')], total: 1 })
  svc.reviewRoleRequest.mockReset().mockResolvedValue(undefined)
  chat.listConversations.mockReset().mockResolvedValue([])
  chat.listDirectThreads.mockReset().mockResolvedValue(new Map())
  chat.listThread.mockReset().mockResolvedValue([])
  chat.markConversationRead.mockReset().mockResolvedValue(undefined)
  chat.sendReply.mockReset().mockImplementation(async (_to: unknown, body: string) => {
    const sent = { id: 'm1', conversation_id: 'c1', sender_id: 'admin-1', body, created_at: '2026-11-20T10:00:00Z' }
    chat.listThread.mockResolvedValue([sent])
    return sent
  })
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

  const withDock = () =>
    render(
      <>
        <RoleRequestsSection />
        <ChatDock />
      </>,
    )

  it('writes to the requester from the panel at the bottom, and keeps the draft', async () => {
    withDock()
    await userEvent.click(await screen.findByRole('button', { name: 'Mensajes' }))
    const panel = () => within(screen.getByRole('complementary', { name: 'Mensajes con Ana Paz' }))
    expect(panel().getByText('Aún no hay mensajes.')).toBeInTheDocument()
    await userEvent.type(panel().getByLabelText('Mensaje'), ' ¿Qué publicarás? ')
    await userEvent.click(panel().getByRole('button', { name: 'Enviar' }))
    expect(chat.sendReply).toHaveBeenCalledWith({ otherId: 'u1', projectId: null, pinId: null }, '¿Qué publicarás?')
    expect(await panel().findByText('¿Qué publicarás?')).toBeInTheDocument()

    await userEvent.type(panel().getByLabelText('Mensaje'), 'borrador')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mensajes' }))
    expect(panel().getByLabelText('Mensaje')).toHaveValue('borrador')
    await userEvent.click(panel().getByRole('button', { name: 'Minimizar mensajes' }))
    expect(screen.getByRole('button', { name: 'Mensajes' })).toHaveFocus()
  })

  it('shows the history and what is unread', async () => {
    chat.listDirectThreads.mockResolvedValue(new Map([['u1', { id: 'c1', unread: 2 }]]))
    chat.listThread.mockResolvedValue([{ id: 'm0', conversation_id: 'c1', sender_id: 'u1', recipient_id: 'admin-1', read_at: null, body: 'Hola', created_at: '2026-11-20T10:00:00Z' }])
    withDock()
    expect(await screen.findByLabelText('2 sin leer')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Mensajes/ }))
    expect(await screen.findByText('Hola')).toBeInTheDocument()
    expect(chat.listThread).toHaveBeenCalledWith('c1')
    expect(chat.markConversationRead).toHaveBeenCalledWith('c1', 'admin-1')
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
    expect(screen.queryByRole('button', { name: 'Mensajes' })).not.toBeInTheDocument()
  })
})

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ listConversations: vi.fn(), listThread: vi.fn(), markConversationRead: vi.fn(), sendReply: vi.fn() }))
vi.mock('../services/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/messages')>()),
  ...svc,
}))

import { getAuthSnapshot } from '../services/authService'
import { followSentMessage, getChatDock, resetChatDock } from '../services/chatDock'
import { getToast } from '../services/toast'
import { SIGNED_OUT, SUBSCRIBER } from '../test/auth'
import ChatDock from './ChatDock'

const CONVERSATION = {
  id: 'c1',
  otherId: 'u1',
  projectId: 'p1',
  projectName: 'Casa Norte',
  pinId: null,
  pinTitle: null,
  otherName: 'Ana Paz',
  lastMessage: { body: 'Hola', fromMe: false, createdAt: '2026-12-01T00:00:00Z' },
  lastMessageAt: '2026-12-01T00:00:00Z',
  unread: 2,
}

beforeEach(() => {
  window.location.hash = '#/proyectos'
  vi.mocked(getAuthSnapshot).mockReturnValue(SUBSCRIBER)
  svc.listConversations.mockReset().mockResolvedValue([CONVERSATION])
  svc.listThread.mockReset().mockResolvedValue([])
  svc.markConversationRead.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  window.location.hash = ''
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
})

const bar = () => screen.findByRole('button', { name: /^Mensajes/ })

describe('ChatDock', () => {
  it('opens from its bar to the list, then to a conversation, and links to its page', async () => {
    render(<ChatDock />)
    const folded = await bar()
    expect(within(folded).getByLabelText('2 sin leer')).toBeInTheDocument()
    await userEvent.click(folded)
    await userEvent.click(screen.getByRole('button', { name: /Ana Paz/ }))
    const panel = within(screen.getByRole('complementary', { name: 'Mensajes con Ana Paz' }))
    expect(svc.listThread).toHaveBeenCalledWith('c1')
    expect(panel.getByRole('link', { name: 'Abrir en Mensajes' })).toHaveAttribute('href', '#/cuenta/mensajes/c1')
    await userEvent.click(panel.getByRole('button', { name: 'Volver a las conversaciones' }))
    expect(screen.getByRole('complementary', { name: 'Mensajes' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('is not there on the messages page, signed out, or without conversations', async () => {
    window.location.hash = '#/cuenta/mensajes'
    const first = render(<ChatDock />)
    await vi.waitFor(() => expect(svc.listConversations).toHaveBeenCalled())
    expect(first.container).toBeEmptyDOMElement()
    first.unmount()

    window.location.hash = '#/proyectos'
    svc.listConversations.mockResolvedValue([])
    const second = render(<ChatDock />)
    await vi.waitFor(() => expect(svc.listConversations).toHaveBeenCalledTimes(2))
    expect(second.container).toBeEmptyDOMElement()
    second.unmount()

    vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
    expect(render(<ChatDock />).container).toBeEmptyDOMElement()
  })

  it('on a phone opens the conversation just started only if asked', () => {
    resetChatDock()
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    followSentMessage(
      { id: 'm1', conversation_id: 'c1', sender_id: 'sub-1', recipient_id: 'u1', project_id: 'p1', pin_id: null, body: 'Hola', created_at: 'x' } as never,
      'Casa Norte',
      'Mensaje enviado',
      'Ver mensajes',
    )
    expect(getChatDock().open).toBe(false)
    getToast()?.action?.onClick()
    expect(getChatDock()).toMatchObject({ open: true, target: { conversationId: 'c1' } })
    resetChatDock()
    vi.unstubAllGlobals()
  })
})

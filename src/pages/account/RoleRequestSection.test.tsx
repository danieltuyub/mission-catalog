import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ getMyRoleState: vi.fn(), createRoleRequest: vi.fn() }))
vi.mock('../../services/roleRequests', () => ({ ...svc, MAX_ROLE_MESSAGE: 500 }))
vi.mock('../../services/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/roles')>()),
  listRoles: vi.fn(async () => (await import('../../test/roles')).ROLES),
}))

import RoleRequestSection from './RoleRequestSection'

const request = (status: string) => ({ id: 'r1', userId: 'sub-1', role: 'creator', message: 'x', status, createdAt: '2026-11-20T10:00:00Z' })

beforeEach(() => {
  svc.getMyRoleState.mockReset().mockResolvedValue({ held: ['subscriber'], requests: [] })
  svc.createRoleRequest.mockReset().mockResolvedValue(undefined)
})

describe('RoleRequestSection', () => {
  it('asks for a requestable role, with a message', async () => {
    render(<RoleRequestSection userId="sub-1" />)
    const role = await screen.findByLabelText('Rol')
    expect(role).toHaveValue('creator')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un mensaje')
    expect(svc.createRoleRequest).not.toHaveBeenCalled()
    svc.getMyRoleState.mockResolvedValue({ held: ['subscriber'], requests: [request('pending')] })
    await userEvent.type(screen.getByLabelText('Cuéntanos por qué lo pides'), 'Quiero publicar')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
    expect(svc.createRoleRequest).toHaveBeenCalledWith('creator', 'Quiero publicar')
    expect(await screen.findByText(/está pendiente de revisión/)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('lets a rejected user ask again', async () => {
    svc.getMyRoleState.mockResolvedValue({ held: ['subscriber'], requests: [request('rejected')] })
    render(<RoleRequestSection userId="sub-1" />)
    expect(await screen.findByText(/fue rechazada/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar solicitud' })).toBeInTheDocument()
  })

  it('shows nothing when there is nothing to ask for', async () => {
    svc.getMyRoleState.mockResolvedValue({ held: ['subscriber', 'creator'], requests: [] })
    const { container } = render(<RoleRequestSection userId="sub-1" />)
    await waitFor(() => expect(svc.getMyRoleState).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(container).toBeEmptyDOMElement()
  })
})

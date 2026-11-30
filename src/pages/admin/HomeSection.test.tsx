import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const listAuditLog = vi.hoisted(() => vi.fn())
vi.mock('../../services/auditLog', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/auditLog')>()),
  listAuditLog,
}))

import { getAuthSnapshot } from '../../services/authService'
import { ADMIN, SIGNED_OUT, SUBSCRIBER } from '../../test/auth'
import HomeSection from './HomeSection'

const entry = { id: 1, createdAt: '2026-11-30T12:00:00Z', action: 'skill.created', entityLabel: 'Pintura' }

beforeEach(() => {
  listAuditLog.mockReset().mockResolvedValue({ entries: [entry], total: 1 })
})
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
})

describe('HomeSection', () => {
  it('shows admins what is waiting and what happened lately', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
    render(<HomeSection pending={3} unverified={2} unreadContacts={1} />)
    expect(screen.getByRole('link', { name: /Solicitudes pendientes\s*3/ })).toHaveAttribute('href', '#/admin/solicitudes')
    expect(screen.getByRole('link', { name: /Contactos sin leer\s*1/ })).toHaveAttribute('href', '#/admin/contacto')
    expect(screen.getByRole('link', { name: /Fichas por validar\s*2/ })).toHaveAttribute('href', '#/admin/validaciones')
    expect(await screen.findByText(': Pintura')).toBeInTheDocument()
    expect(listAuditLog).toHaveBeenCalledWith({ page: 1, pageSize: 5 })
  })

  it('shows only what the permissions open', () => {
    vi.mocked(getAuthSnapshot).mockReturnValue({ ...SUBSCRIBER, permissions: ['catalogs.manage'] })
    render(<HomeSection pending={null} unverified={null} unreadContacts={0} />)
    expect(screen.getByText('Elige una sección en el menú.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(listAuditLog).not.toHaveBeenCalled()
  })
})

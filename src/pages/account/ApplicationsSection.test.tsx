import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listMyApplications, listReceivedApplications, markApplicationsSeen } from '../../services/applications'
import { getAuthSnapshot } from '../../services/authService'
import { CREATOR, SIGNED_OUT, SUBSCRIBER } from '../../test/auth'
import ApplicationsSection from './ApplicationsSection'

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SUBSCRIBER)
  vi.mocked(markApplicationsSeen).mockClear()
})
afterEach(() => {
  window.location.hash = ''
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
})

describe('ApplicationsSection', () => {
  it('lists what was sent, flags the news and marks it seen', async () => {
    vi.mocked(listMyApplications).mockResolvedValueOnce([
      { id: 'a1', projectId: 'p1', projectName: 'Casa Norte', status: 'rejected', message: 'Hola', note: 'Sin cupo', createdAt: '2026-12-01T00:00:00Z', unseen: true },
    ])
    render(<ApplicationsSection />)
    expect(await screen.findByRole('link', { name: 'Casa Norte' })).toHaveAttribute('href', '#/proyectos/p1')
    expect(screen.getByText('Motivo: Sin cupo')).toBeInTheDocument()
    expect(screen.getByText('Nuevo')).toBeInTheDocument()
    expect(markApplicationsSeen).toHaveBeenCalledTimes(1)
  })

  it('says when there are none, without marking anything', async () => {
    render(<ApplicationsSection />)
    expect(await screen.findByText('Aún no has enviado ninguna postulación.')).toBeInTheDocument()
    expect(markApplicationsSeen).not.toHaveBeenCalled()
  })

  it('lets a creator open the received ones', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(CREATOR)
    window.location.hash = '#/cuenta/postulaciones/recibidas'
    vi.mocked(listReceivedApplications).mockResolvedValueOnce([
      { id: 'a2', projectId: 'p1', projectName: 'Casa Norte', applicantName: 'Ana Pérez', status: 'pending', createdAt: '2026-12-01T00:00:00Z' },
    ])
    render(<ApplicationsSection />)
    expect(await screen.findByRole('link', { name: 'Ana Pérez' })).toHaveAttribute('href', '#/cuenta/postulaciones/recibidas/a2')
    expect(screen.getByRole('link', { name: 'Enviadas' })).toBeInTheDocument()
    expect(markApplicationsSeen).not.toHaveBeenCalled()
  })
})

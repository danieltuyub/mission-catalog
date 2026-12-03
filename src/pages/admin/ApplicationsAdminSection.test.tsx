import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listReviewableApplications, type ReceivedApplication } from '../../services/applications'
import { getAuthSnapshot } from '../../services/authService'
import { ADMIN, SIGNED_OUT } from '../../test/auth'
import ApplicationsAdminSection from './ApplicationsAdminSection'

const application = (id: string, projectId: string, projectName: string, applicantName: string): ReceivedApplication => ({
  id,
  projectId,
  projectName,
  applicantName,
  status: 'pending',
  createdAt: '2026-12-01T00:00:00Z',
})

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
  vi.mocked(listReviewableApplications)
    .mockReset()
    .mockImplementation(async (filter) =>
      filter === 'pending'
        ? [application('a1', 'p1', 'Casa Norte', 'Ana'), application('a2', 'p2', 'Casa Sur', 'Beto'), application('a3', 'p1', 'Casa Norte', 'Caro')]
        : [],
    )
})
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
})

describe('ApplicationsAdminSection', () => {
  it('groups what waits by project and filters by one', async () => {
    render(<ApplicationsAdminSection />)
    const north = within(await screen.findByRole('region', { name: 'Casa Norte' }))
    expect(north.getAllByRole('link').map((l) => l.textContent)).toEqual(['Ana', 'Caro'])
    expect(north.getByRole('link', { name: 'Ana' })).toHaveAttribute('href', '#/admin/postulaciones/a1')
    expect(screen.getByRole('option', { name: 'Casa Norte (2)' })).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Proyecto' }), 'p2')
    expect(screen.queryByRole('heading', { name: 'Casa Sur' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Casa Norte' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Beto' })).toBeInTheDocument()
  })

  it('shows the history apart', async () => {
    render(<ApplicationsAdminSection />)
    await userEvent.click(await screen.findByRole('button', { name: /^Historial/ }))
    expect(await screen.findByText('Aún no hay postulaciones respondidas.')).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { listHomeProjects, listHomeVideos, setHomeProjects } from '../../services/home'
import { listAdminProjects, type AdminProject } from '../../services/projectAdmin'
import type { Project } from '../../types'
import HomePageSection from './HomePageSection'

vi.mock('../../services/home', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/home')>()),
  listHomeVideos: vi.fn(),
  listHomeProjects: vi.fn(),
  setHomeProjects: vi.fn(),
}))
vi.mock('../../services/projectAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/projectAdmin')>()),
  listAdminProjects: vi.fn(),
}))
vi.mock('./HomeSisterSites', () => ({ default: () => null }))

const project = (id: string, name: string, status: Project['status']) => ({ id, name, status }) as AdminProject & Project

describe('HomePageSection', () => {
  it('offers projects by status, shows the status of the chosen ones and removes those not open', async () => {
    const chosen = [project('a', 'Abierta', 'open'), project('b', 'Cerrada', 'closed')]
    vi.mocked(listHomeVideos).mockResolvedValue([])
    vi.mocked(listHomeProjects).mockResolvedValue(chosen)
    vi.mocked(listAdminProjects).mockResolvedValue([...chosen, project('c', 'Nueva', 'open'), project('d', 'Dormida', 'paused')])
    render(<HomePageSection />)

    expect(await screen.findByText('1 proyecto elegido no está abierto.')).toBeInTheDocument()
    expect(screen.getByText('Cerrada').closest('li')).toHaveTextContent('Cerrado')
    const search = screen.getByLabelText(/Agregar proyecto/)
    await userEvent.click(search)
    expect(screen.getByRole('option', { name: 'Nueva' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Dormida/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pausado (1)' }))
    await userEvent.click(search)
    expect(screen.getByRole('option', { name: 'Dormida' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Quitarlo' }))
    expect(setHomeProjects).toHaveBeenCalledWith(['a'])
  })
})

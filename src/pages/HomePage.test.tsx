import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { getActiveHomeVideo, listHomeProjects } from '../services/home'
import type { Project } from '../types'
import HomePage from './HomePage'

vi.mock('../components/HomeMap', () => ({ default: () => <div>home map</div> }))
vi.mock('../services/home', () => ({ getActiveHomeVideo: vi.fn(), listHomeProjects: vi.fn() }))

describe('HomePage', () => {
  it('shows the mission, the video on show, the chosen projects and the sister site', async () => {
    vi.mocked(getActiveHomeVideo).mockResolvedValue({ id: '1', title: 'Historia', description: 'Lo que hacemos', youtubeId: 'oePQkt3L-uo', active: true })
    vi.mocked(listHomeProjects).mockResolvedValue([{ id: 'p1', name: 'Casa Norte', status: 'open' } as Project])
    const { container } = render(<HomePage />)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '¿Dónde estás tú?' })).toBeInTheDocument()
    expect(screen.getByText('Puede que haya comunidad más cerca de lo que imaginas.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir el mapa' })).toHaveAttribute('href', '#/mapa')
    expect(screen.getByRole('link', { name: 'Búscate en el mapa' })).toHaveAttribute('href', '#/mapa')
    expect(await screen.findByRole('link', { name: 'Casa Norte' })).toHaveAttribute('href', '#/proyectos/p1')
    expect(screen.getByRole('link', { name: /The Last Reformation/ })).toHaveAttribute('href', 'https://thelastreformation.com')
    expect(screen.getByText('Lo que hacemos')).toBeInTheDocument()
    // The player is only loaded on request.
    expect(container.querySelector('iframe')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir video: Historia' }))
    expect(screen.getByTitle('Historia')).toHaveAttribute('src', expect.stringContaining('youtube-nocookie.com/embed/oePQkt3L-uo'))
  })

  it('turns more than three projects into a carousel with arrows', async () => {
    vi.mocked(getActiveHomeVideo).mockResolvedValue(null)
    const projects = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Casa ${i}`, status: 'open' }) as Project)
    vi.mocked(listHomeProjects).mockResolvedValue(projects(3))
    const grid = render(<HomePage />)
    expect(await screen.findByRole('link', { name: 'Casa 2' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Proyectos siguientes' })).not.toBeInTheDocument()
    grid.unmount()

    vi.mocked(listHomeProjects).mockResolvedValue(projects(4))
    render(<HomePage />)
    expect(await screen.findByRole('button', { name: 'Proyectos siguientes' })).toHaveAttribute('aria-disabled', 'false')
    expect(screen.getByRole('button', { name: 'Proyectos anteriores' })).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Ir a la página 2 de 2' }))
    expect(screen.getByRole('button', { name: 'Proyectos anteriores' })).toHaveAttribute('aria-disabled', 'false')
  })

  it('leaves out the video and the projects when there are none', async () => {
    vi.mocked(getActiveHomeVideo).mockRejectedValue(new Error('down'))
    vi.mocked(listHomeProjects).mockResolvedValue([])
    render(<HomePage />)
    expect(await screen.findByText('home map')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reproducir/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Proyectos' })).not.toBeInTheDocument()
  })
})

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getActiveHomeVideo, listHomeProjects } from '../services/home'
import { listSisterSites } from '../services/sisterSites'
import i18n from '../i18n'
import type { Project } from '../types'
import HomePage from './HomePage'

vi.mock('../components/HomeMap', () => ({ default: () => <div>home map</div> }))
vi.mock('../services/home', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/home')>()),
  getActiveHomeVideo: vi.fn(),
  listHomeProjects: vi.fn(),
}))
vi.mock('../services/sisterSites', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/sisterSites')>()),
  listSisterSites: vi.fn(),
}))

const video = { id: '1', title: 'Historia', titleEn: 'Story', description: 'Lo que hacemos', descriptionEn: '', youtubeId: 'oePQkt3L-uo', active: true, button: 'none' as const, buttonProjectId: null }
const site = { id: 's1', name: 'The Last Reformation', url: 'https://thelastreformation.com', descriptionEs: 'Discipulado', descriptionEn: 'Discipleship', active: true }

beforeEach(() => {
  vi.mocked(listSisterSites).mockReset().mockResolvedValue([site, { ...site, id: 's2', name: 'Oculto', active: false }])
})

describe('HomePage', () => {
  it('shows the mission, the video on show, the chosen projects and the sister site', async () => {
    vi.mocked(getActiveHomeVideo).mockResolvedValue(video)
    vi.mocked(listHomeProjects).mockResolvedValue([{ id: 'p1', name: 'Casa Norte', status: 'open' } as Project])
    const { container } = render(<HomePage />)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '¿Dónde estás tú?' })).toBeInTheDocument()
    expect(screen.getByText('Puede que haya comunidad más cerca de lo que imaginas.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir el mapa' })).toHaveAttribute('href', '#/mapa')
    expect(screen.getByRole('link', { name: 'Búscate en el mapa' })).toHaveAttribute('href', '#/mapa')
    expect(await screen.findByRole('link', { name: 'Casa Norte' })).toHaveAttribute('href', '#/proyectos/p1')
    expect(await screen.findByRole('link', { name: /The Last Reformation/ })).toHaveAttribute('href', 'https://thelastreformation.com')
    expect(screen.queryByText('Oculto')).not.toBeInTheDocument()
    expect(screen.getByText('Lo que hacemos')).toBeInTheDocument()
    // The player is only loaded on request.
    expect(container.querySelector('iframe')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Reproducir video: Historia' }))
    expect(screen.getByTitle('Historia')).toHaveAttribute('src', expect.stringContaining('youtube-nocookie.com/embed/oePQkt3L-uo'))
  })

  it('puts beside the video the button chosen for it', async () => {
    vi.mocked(listHomeProjects).mockResolvedValue([])
    vi.mocked(getActiveHomeVideo).mockResolvedValue({ ...video, button: 'project', buttonProjectId: 'p9' })
    const chosen = render(<HomePage />)
    expect(await screen.findByRole('link', { name: 'Ver el proyecto' })).toHaveAttribute('href', '#/proyectos/p9')
    chosen.unmount()

    vi.mocked(getActiveHomeVideo).mockResolvedValue(video)
    render(<HomePage />)
    expect(await screen.findByRole('heading', { name: 'Historia' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Ver proyectos' })).toHaveLength(1)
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

  it('shows the video and the sister sites in English, falling back to Spanish', async () => {
    vi.mocked(getActiveHomeVideo).mockResolvedValue(video)
    vi.mocked(listHomeProjects).mockResolvedValue([])
    await i18n.changeLanguage('en')
    render(<HomePage />)
    expect(await screen.findByRole('heading', { name: 'Story' })).toBeInTheDocument()
    expect(screen.getByText('Lo que hacemos')).toBeInTheDocument()
    expect(await screen.findByText('Discipleship')).toBeInTheDocument()
    expect(screen.getByText('Other communities that share the same mission.')).toBeInTheDocument()
    await i18n.changeLanguage('es')
  })

  it('leaves out the video and the projects when there are none', async () => {
    vi.mocked(getActiveHomeVideo).mockRejectedValue(new Error('down'))
    vi.mocked(listHomeProjects).mockResolvedValue([])
    render(<HomePage />)
    expect(await screen.findByText('home map')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reproducir/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Proyectos' })).not.toBeInTheDocument()
  })

  it('tells why the site exists as need, response and belief', () => {
    vi.mocked(getActiveHomeVideo).mockResolvedValue(null)
    vi.mocked(listHomeProjects).mockResolvedValue([])
    render(<HomePage />)
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['La necesidad', 'La respuesta', 'Lo que creemos'])
  })
})

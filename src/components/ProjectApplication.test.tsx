import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyToProject, getLastContact, listMyApplications, withdrawApplication, type MyApplication } from '../services/applications'
import { getVerificationStates } from '../services/profileDetails'
import ProjectApplication from './ProjectApplication'

vi.mock('../services/profileDetails', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/profileDetails')>()),
  getVerificationStates: vi.fn(),
}))

const application = (over: Partial<MyApplication> = {}): MyApplication => ({
  id: 'a1', projectId: 'p1', projectName: 'Casa', status: 'pending', message: 'Hola', note: '', createdAt: '2026-12-01T00:00:00Z', unseen: false, ...over,
})

const show = (accepting = true) => render(<ProjectApplication projectId="p1" userId="sub-1" accepting={accepting} />)
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.mocked(getVerificationStates).mockReset().mockResolvedValue({ testimony: 'verified', spiritual_skills: 'verified' })
  vi.mocked(listMyApplications).mockReset().mockResolvedValue([])
  vi.mocked(applyToProject).mockClear()
  vi.mocked(withdrawApplication).mockClear()
})

describe('ProjectApplication', () => {
  it('asks for a message and the consent before sending; phone and email are optional', async () => {
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Quiero participar' }))
    await press('Enviar solicitud')
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe tu presentación')
    await userEvent.type(screen.getByLabelText('Preséntate *'), 'Quiero ayudar')
    await press('Enviar solicitud')
    expect(screen.getByRole('alert')).toHaveTextContent('aceptar compartir tu perfil')
    expect(applyToProject).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('checkbox'))
    await press('Enviar solicitud')
    expect(applyToProject).toHaveBeenCalledWith('p1', { message: 'Quiero ayudar', phone: '', email: '' })
  })

  it('starts from the contact of the latest application, which can be changed', async () => {
    vi.mocked(getLastContact).mockResolvedValueOnce({ phone: '555 1', email: 'ana@example.invalid' })
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Quiero participar' }))
    expect(await screen.findByDisplayValue('555 1')).toBeInTheDocument()
    expect(screen.getByText('Usamos el contacto de tu última postulación.')).toBeInTheDocument()
    expect(getLastContact).toHaveBeenCalledWith('sub-1')
    await userEvent.clear(screen.getByLabelText('Email (opcional)'))
    await userEvent.type(screen.getByLabelText('Preséntate *'), 'Hola')
    await userEvent.click(screen.getByRole('checkbox'))
    await press('Enviar solicitud')
    expect(applyToProject).toHaveBeenCalledWith('p1', { message: 'Hola', phone: '555 1', email: '' })
  })

  it('shows a waiting application and withdraws it after confirming', async () => {
    vi.mocked(listMyApplications).mockResolvedValue([application()])
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Retirar solicitud' }))
    expect(screen.queryByRole('button', { name: 'Quiero participar' })).not.toBeInTheDocument()
    await press('Sí, retirar')
    expect(withdrawApplication).toHaveBeenCalledWith('a1')
  })

  it('shows the reason of a rejection and offers to apply again', async () => {
    vi.mocked(listMyApplications).mockResolvedValue([application({ status: 'rejected', note: 'Sin cupo' })])
    show()
    expect(await screen.findByText('Motivo: Sin cupo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volver a postular' })).toBeInTheDocument()
  })

  it('does not offer to apply while a verification is missing', async () => {
    vi.mocked(getVerificationStates).mockResolvedValue({ testimony: 'verified', spiritual_skills: 'outdated' })
    show()
    expect(await screen.findByText('Para postular necesitas tu perfil validado')).toBeInTheDocument()
    expect(screen.getByText('Habilidades espirituales').closest('li')).toHaveTextContent('Pendiente de nueva validación')
    expect(screen.getByRole('link', { name: 'Completar mi ficha' })).toHaveAttribute('href', '#/cuenta/ficha')
    expect(screen.queryByRole('button', { name: 'Quiero participar' })).not.toBeInTheDocument()
  })

  it('shows nothing when the project takes none and none was sent', async () => {
    const { container } = show(false)
    await vi.waitFor(() => expect(listMyApplications).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})

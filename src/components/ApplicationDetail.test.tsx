import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./profile/ProfileCards', () => ({ default: ({ userId }: { userId: string }) => <p>ficha {userId}</p> }))
const sendReply = vi.hoisted(() => vi.fn())
vi.mock('../services/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/messages')>()),
  sendReply,
}))
vi.mock('../services/profileDetails', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/profileDetails')>()),
  getSkillChoices: vi.fn(async () => ({ catalog: [], selected: ['s1'] })),
}))

import { getApplication, reviewApplication, type ApplicationDetails } from '../services/applications'
import { getAuthSnapshot } from '../services/authService'
import { getProjectSkillChoices } from '../services/projectSkills'
import { CREATOR, SIGNED_OUT } from '../test/auth'
import ApplicationDetail from './ApplicationDetail'

const PENDING: ApplicationDetails = {
  id: 'a1',
  projectId: 'p1',
  projectName: 'Casa Norte',
  userId: 'u1',
  applicantName: 'Ana Pérez',
  status: 'pending',
  message: 'Quiero ayudar',
  createdAt: '2026-12-01T00:00:00Z',
  contact: { phone: '555 1', email: 'ana@example.invalid' },
  history: [{ actorName: 'Ana Pérez', from: null, to: 'pending', note: '', createdAt: '2026-12-01T00:00:00Z' }],
}
const skill = (id: string) => ({ id, category: 'spiritual' as const, nameEs: id, nameEn: id, active: true, area: null })

const show = () => render(<ApplicationDetail applicationId="a1" back="#/cuenta/postulaciones/recibidas" />)

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(CREATOR)
  vi.mocked(getApplication).mockReset().mockResolvedValue(PENDING)
  vi.mocked(reviewApplication).mockReset().mockResolvedValue(undefined)
  sendReply.mockReset().mockResolvedValue({})
})
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
})

describe('ApplicationDetail', () => {
  it('shows the match, the contact and the sheet, and writes to the applicant about the project', async () => {
    vi.mocked(getProjectSkillChoices).mockResolvedValueOnce({ catalog: [skill('s1'), skill('s2')], selected: ['s1', 's2'] })
    show()
    expect(await screen.findByText('Coincide en 1 de 2 habilidades')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '555 1' })).toHaveAttribute('href', 'tel:5551')
    expect(screen.getByRole('link', { name: 'ana@example.invalid' })).toHaveAttribute('href', 'mailto:ana@example.invalid')
    expect(screen.getByText('ficha u1')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Mensaje' }), 'Hola')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(sendReply).toHaveBeenCalledWith({ otherId: 'u1', projectId: 'p1', pinId: null }, 'Hola')
  })

  it('asks for a reason to reject, and sends the status it was looking at', async () => {
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Denegar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el motivo para denegar.')
    expect(reviewApplication).not.toHaveBeenCalled()
    await userEvent.type(screen.getByRole('textbox', { name: 'Nota o motivo' }), 'Sin cupo')
    await userEvent.click(screen.getByRole('button', { name: 'Denegar' }))
    expect(reviewApplication).toHaveBeenCalledWith('a1', false, 'Sin cupo', 'pending')
  })

  it('reads again after a refusal, keeping the reason in sight', async () => {
    vi.mocked(reviewApplication).mockRejectedValueOnce(new Error('Cambió'))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Aprobar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cambió')
    expect(getApplication).toHaveBeenCalledTimes(2)
  })

  it('closes the sheet and contact once rejected, and can still approve', async () => {
    vi.mocked(getApplication).mockResolvedValue({ ...PENDING, status: 'rejected', contact: null })
    show()
    expect(await screen.findByRole('button', { name: 'Aprobar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Denegar' })).not.toBeInTheDocument()
    expect(screen.queryByText('ficha u1')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enviar mensaje' })).not.toBeInTheDocument()
  })

  it('says when it is not there to review', async () => {
    vi.mocked(getApplication).mockResolvedValue(null)
    show()
    expect(await screen.findByText('No se encontró esta solicitud.')).toBeInTheDocument()
  })
})

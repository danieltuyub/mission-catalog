import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({
  listProfilePinRequestsPage: vi.fn(),
  countPendingProfilePins: vi.fn(),
  countReviewedProfilePins: vi.fn(),
  reviewProfilePin: vi.fn(),
}))
vi.mock('../../services/profilePins', () => ({ ...svc, PROFILE_PIN_PAGE_SIZE: 10 }))
const details = vi.hoisted(() => ({ getProfileDetails: vi.fn(), getVerificationStates: vi.fn() }))
vi.mock('../../services/profileDetails', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/profileDetails')>()),
  ...details,
}))
vi.mock('../../services/userDirectory', () => ({ listUserDirectory: vi.fn(async () => []) }))
vi.mock('../../components/AdminPinsMap', () => ({ default: () => null }))

import { getAuthSnapshot } from '../../services/authService'
import { getToast } from '../../services/toast'
import { ADMIN, SIGNED_OUT, SUBSCRIBER } from '../../test/auth'
import ProfilePinRequestsSection from './ProfilePinRequestsSection'

const request = (over: object = {}) => ({
  id: 'r1', userId: 'u1', title: 'Ana', kind: 'family', lat: 1, lng: 2, country: 'México', region: '', city: 'Mérida',
  languages: ['es'], imagePath: null, status: 'pending', createdAt: '2026-11-20T10:00:00.123456+00:00', ...over,
})

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
  Object.values(svc).forEach((f) => f.mockReset().mockResolvedValue(undefined))
  svc.listProfilePinRequestsPage.mockResolvedValue({ requests: [request()], total: 1 })
  svc.countPendingProfilePins.mockResolvedValue(1)
  svc.countReviewedProfilePins.mockResolvedValue(0)
  details.getProfileDetails.mockResolvedValue({ testimony: 'Creí' })
  details.getVerificationStates.mockResolvedValue({ testimony: 'verified', spiritual_skills: 'none' })
})
afterEach(() => vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT))

describe('ProfilePinRequestsSection', () => {
  it('approves the request as it was read', async () => {
    render(<ProfilePinRequestsSection />)
    expect(await screen.findByText(/Familia · Mérida, México · Español/)).toBeInTheDocument()
    expect(await screen.findByText('Creí')).toBeInTheDocument()
    expect(screen.queryByText(/Sin testimonio validado/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar' }))
    expect(svc.reviewProfilePin).toHaveBeenCalledWith(request(), true)
    expect(getToast()?.message).toBe('Pin autorizado')
  })

  it('warns that without a verified testimony the pin stays hidden, and asks before rejecting', async () => {
    details.getVerificationStates.mockResolvedValue({ testimony: 'outdated', spiritual_skills: 'none' })
    render(<ProfilePinRequestsSection />)
    expect(await screen.findByText(/Sin testimonio validado/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Rechazar' }))
    expect(svc.reviewProfilePin).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, rechazar' }))
    expect(svc.reviewProfilePin).toHaveBeenCalledWith(request(), false)
  })

  it('offers nothing on the own request to a reviewer who is not an admin', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(SUBSCRIBER)
    svc.listProfilePinRequestsPage.mockResolvedValue({ requests: [request({ userId: SUBSCRIBER.userId })], total: 1 })
    render(<ProfilePinRequestsSection />)
    expect(await screen.findByText('La revisa otro administrador.')).toBeInTheDocument()
    expect(screen.getByText('Tu solicitud')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument()
  })

  it('lets an admin approve their own request', async () => {
    const own = request({ userId: ADMIN.userId })
    svc.listProfilePinRequestsPage.mockResolvedValue({ requests: [own], total: 1 })
    render(<ProfilePinRequestsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Aprobar' }))
    expect(svc.reviewProfilePin).toHaveBeenCalledWith(own, true)
    expect(screen.queryByText(/Es tu propia solicitud/)).not.toBeInTheDocument()
  })
})

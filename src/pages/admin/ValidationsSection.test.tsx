import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ listPendingVerifications: vi.fn(), getProfileNames: vi.fn(), getZoneReasons: vi.fn() }))
vi.mock('../../services/verifications', () => svc)
// The profile has its own tests.
vi.mock('./UserProfileView', () => ({ default: ({ userId }: { userId: string }) => <p>ficha {userId}</p> }))

import { getAuthSnapshot } from '../../services/authService'
import { ADMIN, SIGNED_OUT, SUBSCRIBER } from '../../test/auth'
import ValidationsSection from './ValidationsSection'

beforeEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
  svc.listPendingVerifications.mockReset().mockResolvedValue([])
  svc.getProfileNames.mockReset().mockResolvedValue(new Map())
  svc.getZoneReasons.mockReset().mockResolvedValue(new Map())
})
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
  window.location.hash = ''
})

describe('ValidationsSection', () => {
  it('lists who is waiting, by name, with a link to review', async () => {
    svc.listPendingVerifications.mockResolvedValue([
      { userId: 'u2', subjects: ['spiritual_skills'], again: ['spiritual_skills'] },
      { userId: 'u1', subjects: ['testimony'], again: [] },
    ])
    svc.getProfileNames.mockResolvedValue(new Map([['u1', 'Ana'], ['u2', 'Zoe']]))
    render(<ValidationsSection />)
    expect((await screen.findAllByRole('heading')).map((h) => h.textContent)).toEqual(['Ana', 'Zoe'])
    expect(screen.getByRole('link', { name: 'Revisar la ficha de Ana' })).toHaveAttribute('href', '#/admin/validaciones/u1')
    expect(screen.getByText('Testimonio · Nueva')).toBeInTheDocument()
    expect(screen.getByText('Habilidades espirituales · Revalidar')).toBeInTheDocument()
    expect(svc.listPendingVerifications).toHaveBeenCalledWith('admin-1', false)
  })

  it('tells a zone verifier why each profile is theirs', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue({ ...SUBSCRIBER, permissions: [], zones: { 'profiles.verify': ['MX'] } })
    svc.listPendingVerifications.mockResolvedValue([
      { userId: 'u1', subjects: ['testimony'], again: [] },
      { userId: 'u2', subjects: ['testimony'], again: [] },
    ])
    svc.getZoneReasons.mockResolvedValue(new Map([['u1', { byPin: true, countryCode: 'MX' }], ['u2', { byPin: false, countryCode: 'MX' }]]))
    render(<ValidationsSection />)
    expect(await screen.findByText('Te toca por su pin en México')).toBeInTheDocument()
    expect(screen.getByText('Te toca por su país de origen: México')).toBeInTheDocument()
  })

  it('says when nobody is waiting', async () => {
    render(<ValidationsSection />)
    expect(await screen.findByText('No hay fichas por validar.')).toBeInTheDocument()
  })

  it('opens the profile of the route', () => {
    window.location.hash = '#/admin/validaciones/u1'
    render(<ValidationsSection />)
    expect(screen.getByText('ficha u1')).toBeInTheDocument()
  })
})

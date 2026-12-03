import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({
  id: 'r1', requested_by: 'u1', title: 'Casa', description: '', lat: 19, lng: -99, image_path: null, country: 'México', country_code: 'MX',
  region: '', city: '', languages: ['es'], kind: 'church', status: 'pending', created_at: '2026-12-01T00:00:00Z', pin_id: null, remove_image: false,
}))
vi.mock('../../services/pinRequests', () => ({
  listRequestsPage: vi.fn(async () => ({ requests: [request], total: 1 })),
  countPendingRequests: vi.fn(async () => 1),
  countReviewedRequests: vi.fn(async () => 0),
  approveRequest: vi.fn(),
  rejectRequest: vi.fn(),
  REVIEW_PAGE_SIZE: 10,
}))
vi.mock('../../services/pinService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/pinService')>()),
  getPins: vi.fn(async () => []),
}))
vi.mock('../../services/userDirectory', () => ({ listUserDirectory: vi.fn(async () => []) }))

import { getAuthSnapshot } from '../../services/authService'
import { SIGNED_OUT, SUBSCRIBER } from '../../test/auth'
import PinRequestsSection from './PinRequestsSection'

const zoned = { ...SUBSCRIBER, permissions: [], zones: { 'pins.approve': ['MX'], 'pins.write': ['MX'] } }

afterEach(() => vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT))

describe('PinRequestsSection, for a zone admin', () => {
  it('approves within the zone, and says which country is outside it', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(zoned)
    render(<PinRequestsSection />)
    expect(await screen.findByRole('button', { name: 'Aprobar' })).toBeEnabled()
    const country = screen.getByRole('combobox', { name: 'País' })
    await userEvent.clear(country)
    await userEvent.type(country, 'España')
    expect(screen.getByRole('button', { name: 'Aprobar' })).toBeDisabled()
    expect(screen.getByText('España está fuera de tus zonas: lo aprueba un administrador de esa zona.')).toBeInTheDocument()
  })
})

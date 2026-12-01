import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/pinRequests', () => ({ countPendingRequests: vi.fn(async () => 2) }))
vi.mock('../../services/profilePins', () => ({ countPendingProfilePins: vi.fn(async () => 0) }))
vi.mock('../../services/roleRequests', () => ({ countPendingRoleRequests: vi.fn(async () => 1) }))
// The sections have their own tests: here only the tabs.
vi.mock('./PinRequestsSection', () => ({ default: () => <p>lista pines</p> }))
vi.mock('./ProfilePinRequestsSection', () => ({ default: () => <p>lista pines de ficha</p> }))
vi.mock('./RoleRequestsSection', () => ({
  default: ({ onPending }: { onPending: (n: number) => void }) => (
    <button type="button" onClick={() => onPending(0)}>
      revisar rol
    </button>
  ),
}))

vi.mock('./UserProfileView', () => ({ default: ({ userId }: { userId: string }) => <p>ficha de {userId}</p> }))

import { getAuthSnapshot } from '../../services/authService'
import { ADMIN, SIGNED_OUT } from '../../test/auth'
import RequestsPanel from './RequestsPanel'

beforeEach(() => vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN))
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
  window.location.hash = ''
})

describe('RequestsPanel', () => {
  it('says what waits in each kind, and follows the reviews', async () => {
    render(<RequestsPanel />)
    expect(screen.getByText('lista pines')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /^Pines\s*2$/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Pines de ficha' })).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: /^Roles\s*1$/ }))
    await userEvent.click(screen.getByRole('button', { name: 'revisar rol' }))
    expect(screen.getByRole('button', { name: 'Roles' })).toBeInTheDocument()
  })

  it('opens a profile over the requests and returns to the same kind', async () => {
    render(<RequestsPanel />)
    await userEvent.click(screen.getByRole('button', { name: /^Roles/ }))
    const go = (hash: string) =>
      act(async () => {
        window.location.hash = hash
        window.dispatchEvent(new HashChangeEvent('hashchange'))
      })
    await go('#/admin/solicitudes/u1')
    expect(screen.getByText('ficha de u1')).toBeInTheDocument()
    expect(screen.getByText('revisar rol')).not.toBeVisible()
    await go('#/admin/solicitudes')
    expect(screen.queryByText('ficha de u1')).not.toBeInTheDocument()
    expect(screen.getByText('revisar rol')).toBeVisible()
  })

  it('opens the linked kind', () => {
    window.location.hash = '#/admin/solicitudes?tipo=profilePins'
    render(<RequestsPanel />)
    expect(screen.getByText('lista pines de ficha')).toBeInTheDocument()
  })
})

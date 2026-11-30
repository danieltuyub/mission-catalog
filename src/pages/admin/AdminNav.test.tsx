import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => ({ loadMenuCollapsed: vi.fn(), saveMenuCollapsed: vi.fn() }))
vi.mock('../../services/adminMenuStorage', () => storage)

import { ADMIN } from '../../test/auth'
import { adminTabsFor } from '../../services/adminTabs'
import AdminNav from './AdminNav'

const show = () => render(<AdminNav tabs={adminTabsFor(ADMIN)} current="inicio" badges={{}} />)

beforeEach(() => {
  storage.loadMenuCollapsed.mockReset().mockReturnValue(null)
  storage.saveMenuCollapsed.mockReset()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AdminNav', () => {
  it('collapses and expands, remembering the choice and keeping the links named', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Contraer menú' }))
    expect(storage.saveMenuCollapsed).toHaveBeenLastCalledWith(true)
    expect(screen.getByRole('link', { name: 'Usuarios' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Expandir menú' }))
    expect(storage.saveMenuCollapsed).toHaveBeenLastCalledWith(false)
  })

  it('starts as it was left', () => {
    storage.loadMenuCollapsed.mockReturnValue(true)
    show()
    expect(screen.getByRole('button', { name: 'Expandir menú' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('starts collapsed on medium screens until the user chooses', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    show()
    expect(screen.getByRole('button', { name: 'Expandir menú' })).toBeInTheDocument()
  })
})

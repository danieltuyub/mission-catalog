import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ listZones: vi.fn(), listCountries: vi.fn(), listUserZones: vi.fn(), saveZone: vi.fn(), deleteZone: vi.fn() }))
vi.mock('../../services/zones', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/zones')>()),
  ...svc,
}))

import ZonesSection from './ZonesSection'

const countries = [
  { code: 'MX', nameEs: 'México', nameEn: 'Mexico', continent: 'north_america' },
  { code: 'ES', nameEs: 'España', nameEn: 'Spain', continent: 'europe' },
]

beforeEach(() => {
  svc.listZones.mockReset().mockResolvedValue([{ id: 'z1', nameEs: 'Norte', nameEn: 'North', active: true, countries: ['MX'] }])
  svc.listCountries.mockReset().mockResolvedValue(countries)
  svc.listUserZones.mockReset().mockResolvedValue(new Map([['u1', { zone_admin: ['z1'] }]]))
  svc.saveZone.mockReset().mockResolvedValue(undefined)
})

describe('ZonesSection', () => {
  it('sums up each zone on its card', async () => {
    render(<ZonesSection />)
    expect(await screen.findByText('1 país')).toBeInTheDocument()
    expect(screen.getByText('México')).toBeInTheDocument()
    expect(screen.getByText('1 administrador')).toBeInTheDocument()
  })

  it('warns before switching off a zone that has administrators', async () => {
    render(<ZonesSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar la zona Norte' }))
    const form = screen.getByRole('form', { name: 'Editar la zona Norte' })
    await userEvent.click(screen.getByRole('checkbox', { name: /Activa/ }))
    await userEvent.click(form.querySelector('button[type="submit"]')!)
    expect(screen.getByRole('alert')).toHaveTextContent('Su administrador dejará de tener acceso')
    expect(svc.saveZone).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Guardar de todos modos' }))
    expect(svc.saveZone).toHaveBeenCalled()
  })

  it('saves a zone with its countries as a whole, adding by continent', async () => {
    render(<ZonesSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar la zona Norte' }))
    const form = screen.getByRole('form', { name: 'Editar la zona Norte' })
    await userEvent.selectOptions(screen.getByLabelText('Añadir continente'), 'europe')
    await userEvent.click(screen.getByRole('button', { name: 'Quitar México' }))
    await userEvent.click(form.querySelector('button[type="submit"]')!)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar de todos modos' }))
    await waitFor(() => expect(svc.saveZone).toHaveBeenCalledWith({ id: 'z1', nameEs: 'Norte', nameEn: 'North', active: true, countries: ['ES'] }))
  })
})

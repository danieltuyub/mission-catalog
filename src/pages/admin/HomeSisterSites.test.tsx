import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { listSisterSites, orderSisterSites, saveSisterSite } from '../../services/sisterSites'
import HomeSisterSites from './HomeSisterSites'

vi.mock('../../services/sisterSites', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/sisterSites')>()),
  listSisterSites: vi.fn(),
  saveSisterSite: vi.fn(),
  orderSisterSites: vi.fn(),
}))

const site = (id: string, name: string) => ({ id, name, url: `https://${id}.org/`, descriptionEs: '', descriptionEn: '', active: true })

describe('HomeSisterSites', () => {
  it('refuses an address without https, adds a site and changes the order', async () => {
    vi.mocked(listSisterSites).mockResolvedValue([site('a', 'Uno'), site('b', 'Dos')])
    render(<HomeSisterSites />)
    await userEvent.type(await screen.findByLabelText('Nombre'), 'Tres')
    await userEvent.type(screen.getByLabelText('Dirección (https)'), 'http://tres.org')
    await userEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('https://')
    expect(saveSisterSite).not.toHaveBeenCalled()
    await userEvent.clear(screen.getByLabelText('Dirección (https)'))
    await userEvent.type(screen.getByLabelText('Dirección (https)'), 'https://tres.org')
    await userEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    expect(saveSisterSite).toHaveBeenCalledWith({ id: undefined, name: 'Tres', url: 'https://tres.org/', descriptionEs: '', descriptionEn: '' })
    await userEvent.click(await screen.findByRole('button', { name: 'Bajar Uno' }))
    expect(orderSisterSites).toHaveBeenCalledWith(['b', 'a'])
  })
})

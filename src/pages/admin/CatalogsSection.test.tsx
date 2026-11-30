import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({
  listCatalogs: vi.fn(),
  addCatalogItem: vi.fn(),
  renameCatalogItem: vi.fn(),
  setCatalogItemActive: vi.fn(),
  saveCatalogOrder: vi.fn(),
}))
vi.mock('../../services/catalogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/catalogs')>()),
  ...svc,
}))

import { getToast } from '../../services/toast'
import CatalogsSection from './CatalogsSection'

const item = (id: string, nameEs: string, position: number, active = true) => ({ id, nameEs, nameEn: id, active, position })
const wiring = item('wiring', 'Electricista', 1)
const plumbing = item('plumbing', 'Plomería', 2, false)

beforeEach(() => {
  svc.listCatalogs.mockReset().mockResolvedValue({ manual: [wiring, plumbing], spiritual: [], training: [item('cftn', 'CFTN', 3)] })
  for (const write of [svc.addCatalogItem, svc.renameCatalogItem, svc.setCatalogItemActive, svc.saveCatalogOrder]) {
    write.mockReset().mockResolvedValue(undefined)
  }
})

afterEach(() => {
  window.location.hash = ''
})

describe('CatalogsSection', () => {
  it('adds a skill at the end of its category, with both names', async () => {
    render(<CatalogsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar' }))
    const form = await screen.findByRole('form', { name: 'Agregar' })
    await userEvent.type(within(form).getByLabelText('Nombre (español)'), 'Albañilería')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('los dos idiomas')
    expect(svc.addCatalogItem).not.toHaveBeenCalled()
    await userEvent.type(within(form).getByLabelText('Nombre (inglés)'), 'Masonry')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(svc.addCatalogItem).toHaveBeenCalledWith('manual', { nameEs: 'Albañilería', nameEn: 'Masonry' }, 3)
    expect(getToast()?.message).toBe('Catálogo guardado')
    await waitFor(() => expect(svc.listCatalogs).toHaveBeenCalledTimes(2))
  })

  it('edits a training, which has a single name', async () => {
    window.location.hash = '#/admin/catalogos/capacitaciones'
    render(<CatalogsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar CFTN' }))
    const form = await screen.findByRole('form', { name: 'Editar CFTN' })
    expect(within(form).queryByLabelText('Nombre (inglés)')).not.toBeInTheDocument()
    await userEvent.type(within(form).getByLabelText('Nombre'), ' 2')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(svc.renameCatalogItem).toHaveBeenCalledWith('training', 'cftn', { nameEs: 'CFTN 2', nameEn: 'cftn' })
  })

  it('links each catalog and opens the one in the address', async () => {
    window.location.hash = '#/admin/catalogos/capacitaciones'
    render(<CatalogsSection />)
    const list = await screen.findByRole('navigation', { name: 'Catálogos' })
    expect(within(list).getByRole('link', { name: /Capacitaciones/ })).toHaveAttribute('aria-current', 'page')
    expect(within(list).getByRole('link', { name: /Manuales/ })).toHaveAttribute('href', '#/admin/catalogos/manuales')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Catálogo' }), 'spiritual')
    expect(window.location.hash).toBe('#/admin/catalogos/espirituales')
    expect(await screen.findByText('Este catálogo está vacío.')).toBeInTheDocument()
  })

  it('reorders with the arrows on the handle, without moving past the ends', async () => {
    render(<CatalogsSection />)
    const first = await screen.findByRole('button', { name: /^Mover Electricista/ })
    fireEvent.keyDown(first, { key: 'ArrowUp' })
    expect(svc.saveCatalogOrder).not.toHaveBeenCalled()
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(svc.saveCatalogOrder).toHaveBeenCalledWith('manual', [plumbing, wiring])
    await waitFor(() => expect(first).toHaveAttribute('aria-disabled', 'false'))
  })

  it('reorders by dragging the handle onto another row', async () => {
    render(<CatalogsSection />)
    const handle = await screen.findByRole('button', { name: /^Mover Plomería/ })
    screen.getAllByRole('listitem').forEach((row) => {
      const bottom = row.textContent?.includes('Electricista') ? 50 : 100
      row.getBoundingClientRect = () => ({ bottom }) as DOMRect
    })
    fireEvent.pointerDown(handle, { button: 0, clientY: 75 })
    fireEvent.pointerMove(window, { clientY: 20 })
    fireEvent.pointerUp(window)
    expect(svc.saveCatalogOrder).toHaveBeenCalledWith('manual', [plumbing, wiring])
    await waitFor(() => expect(handle).toHaveAttribute('aria-disabled', 'false'))
  })

  it('deactivates and reactivates', async () => {
    render(<CatalogsSection />)
    const wiringSwitch = await screen.findByRole('switch', { name: 'Activo: Electricista' })
    expect(wiringSwitch).toBeChecked()
    await userEvent.click(wiringSwitch)
    expect(svc.setCatalogItemActive).toHaveBeenCalledWith('manual', 'wiring', false)
    const plumbingSwitch = screen.getByRole('switch', { name: 'Activo: Plomería' })
    expect(plumbingSwitch).not.toBeChecked()
    await waitFor(() => expect(plumbingSwitch).toBeEnabled())
    await userEvent.click(plumbingSwitch)
    expect(svc.setCatalogItemActive).toHaveBeenCalledWith('manual', 'plumbing', true)
  })
})

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({
  listCatalogs: vi.fn(),
  addCatalogItem: vi.fn(),
  editCatalogItem: vi.fn(),
  setCatalogItemActive: vi.fn(),
  deleteCatalogItem: vi.fn(),
  saveCatalogOrder: vi.fn(),
}))
vi.mock('../../services/catalogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/catalogs')>()),
  ...svc,
}))

import { getToast } from '../../services/toast'
import CatalogsSection from './CatalogsSection'

const item = (id: string, nameEs: string, position: number, active = true) => ({ id, nameEs, nameEn: id, active, position })
const building = item('building', 'Construcción', 1)
const health = item('health', 'Salud', 2)
const wiring = { ...item('wiring', 'Electricista', 1), areaId: 'building' }
const plumbing = { ...item('plumbing', 'Plomería', 2, false), areaId: 'building' }
const dentistry = { ...item('dentistry', 'Odontología', 1), areaId: 'health' }

beforeEach(() => {
  svc.listCatalogs
    .mockReset()
    .mockResolvedValue({ area: [building, health], manual: [wiring, dentistry, plumbing], spiritual: [], training: [item('cftn', 'CFTN', 3)] })
  for (const write of [svc.addCatalogItem, svc.editCatalogItem, svc.setCatalogItemActive, svc.saveCatalogOrder, svc.deleteCatalogItem]) {
    write.mockReset().mockResolvedValue(undefined)
  }
})

afterEach(() => {
  window.location.hash = ''
})

describe('CatalogsSection', () => {
  it('deletes an entry from its edit panel, after asking, and says when it is in use', async () => {
    svc.deleteCatalogItem.mockRejectedValue(new Error('Está en uso: no se puede eliminar. Desactívala.'))
    window.location.hash = '#/admin/catalogos/capacitaciones'
    render(<CatalogsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar CFTN' }))
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(svc.deleteCatalogItem).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))
    expect(svc.deleteCatalogItem).toHaveBeenCalledWith('training', 'cftn')
    await vi.waitFor(() => expect(getToast()?.message).toBe('Está en uso: no se puede eliminar. Desactívala.'))
  })

  it('adds a skill at the end of its area, with an area and both names', async () => {
    render(<CatalogsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar' }))
    const form = await screen.findByRole('form', { name: 'Agregar' })
    await userEvent.type(within(form).getByLabelText('Nombre (español)'), 'Albañilería')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('los dos idiomas')
    await userEvent.type(within(form).getByLabelText('Nombre (inglés)'), 'Masonry')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Elige un área')
    expect(svc.addCatalogItem).not.toHaveBeenCalled()
    await userEvent.selectOptions(within(form).getByLabelText('Área'), 'building')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(svc.addCatalogItem).toHaveBeenCalledWith('manual', { nameEs: 'Albañilería', nameEn: 'Masonry', areaId: 'building' }, 3)
    expect(getToast()?.message).toBe('Catálogo guardado')
    await waitFor(() => expect(svc.listCatalogs).toHaveBeenCalledTimes(2))
  })

  it('preselects the area from its own button', async () => {
    render(<CatalogsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar en Salud' }))
    const form = await screen.findByRole('form', { name: 'Agregar' })
    expect(within(form).getByLabelText('Área')).toHaveValue('health')
  })

  it('moves a skill to the end of another area', async () => {
    render(<CatalogsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Electricista' }))
    const form = await screen.findByRole('form', { name: 'Editar Electricista' })
    await userEvent.selectOptions(within(form).getByLabelText('Área'), 'health')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(svc.editCatalogItem).toHaveBeenCalledWith('manual', 'wiring', { nameEs: 'Electricista', nameEn: 'wiring', areaId: 'health', position: 2 })
  })

  it('asks for an area before the first skill', async () => {
    svc.listCatalogs.mockResolvedValue({ area: [], manual: [], spiritual: [], training: [] })
    render(<CatalogsSection />)
    expect(await screen.findByText(/Primero crea un área/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agregar' })).toBeDisabled()
  })

  it('edits a training, which has a single name', async () => {
    window.location.hash = '#/admin/catalogos/capacitaciones'
    render(<CatalogsSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar CFTN' }))
    const form = await screen.findByRole('form', { name: 'Editar CFTN' })
    expect(within(form).queryByLabelText('Nombre (inglés)')).not.toBeInTheDocument()
    await userEvent.type(within(form).getByLabelText('Nombre'), ' 2')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(svc.editCatalogItem).toHaveBeenCalledWith('training', 'cftn', { nameEs: 'CFTN 2', nameEn: 'cftn' })
  })

  it('links each catalog and opens the one in the address', async () => {
    window.location.hash = '#/admin/catalogos/capacitaciones'
    render(<CatalogsSection />)
    const list = await screen.findByRole('navigation', { name: 'Catálogos' })
    expect(within(list).getByRole('link', { name: /Capacitaciones/ })).toHaveAttribute('aria-current', 'page')
    expect(within(list).getByRole('link', { name: /Profesiones y oficios/ })).toHaveAttribute('href', '#/admin/catalogos/profesiones')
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

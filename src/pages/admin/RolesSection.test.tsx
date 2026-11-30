import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ saveRole: vi.fn(), deleteRole: vi.fn() }))
vi.mock('../../services/roles', async (importOriginal) => {
  const permission = (key: string, nameEs: string) => ({ key, nameEs, nameEn: key, descriptionEs: `Sobre ${nameEs}`, descriptionEn: key })
  return {
    ...(await importOriginal<typeof import('../../services/roles')>()),
    listRoles: vi.fn(async () => (await import('../../test/roles')).ROLES),
    listPermissions: vi.fn(async () => [permission('pins.approve', 'Aprobar pins'), permission('pins.write', 'Gestionar pins')]),
    listRolePermissions: vi.fn(async () => new Map([['helper', ['pins.write']]])),
    saveRole: svc.saveRole,
    deleteRole: svc.deleteRole,
  }
})

import { getToast } from '../../services/toast'
import RolesSection from './RolesSection'

beforeEach(() => {
  svc.saveRole.mockReset().mockResolvedValue(undefined)
  svc.deleteRole.mockReset().mockResolvedValue(undefined)
})

describe('RolesSection', () => {
  it('does not edit the admin role, and only deletes the ones created here', async () => {
    render(<RolesSection />)
    await screen.findByRole('heading', { name: 'Ayudante' })
    expect(screen.queryByRole('button', { name: 'Editar el rol Administrador' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar el rol Suscriptor' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Eliminar' })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))
    expect(svc.deleteRole).toHaveBeenCalledWith('helper')
  })

  it('creates a role with its permissions, warning that approving alone cannot publish', async () => {
    render(<RolesSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo rol' }))
    const form = await screen.findByRole('form', { name: 'Nuevo rol' })
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('los dos idiomas')
    expect(svc.saveRole).not.toHaveBeenCalled()
    await userEvent.type(within(form).getByLabelText('Nombre (español)'), 'Revisor')
    await userEvent.type(within(form).getByLabelText('Nombre (inglés)'), 'Reviewer')
    await userEvent.click(within(form).getByRole('checkbox', { name: 'Aprobar pins' }))
    expect(within(form).getByText(/hace falta también/)).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(svc.saveRole).toHaveBeenCalledWith({ id: null, nameEs: 'Revisor', nameEn: 'Reviewer', requestable: false, permissions: ['pins.approve'] })
    expect(getToast()?.message).toBe('Rol guardado')
  })

  it('edits one, starting from what it holds', async () => {
    render(<RolesSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar el rol Ayudante' }))
    const form = await screen.findByRole('form', { name: 'Editar el rol Ayudante' })
    expect(within(form).getByRole('checkbox', { name: 'Gestionar pins' })).toBeChecked()
    await userEvent.click(within(form).getByRole('checkbox', { name: 'Los usuarios pueden solicitarlo' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(svc.saveRole).toHaveBeenCalledWith({ id: 'helper', nameEs: 'Ayudante', nameEn: 'Helper', requestable: true, permissions: ['pins.write'] })
  })
})

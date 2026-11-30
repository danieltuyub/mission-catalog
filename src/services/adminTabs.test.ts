import { describe, expect, it } from 'vitest'
import { ADMIN, CREATOR, SUBSCRIBER } from '../test/auth'
import { adminTabsFor, hasAdminAccess } from './adminTabs'

const tabs = (...permissions: string[]) => adminTabsFor({ permissions }).map((t) => t.id)

describe('admin tabs', () => {
  it('gives admins every tab', () => {
    expect(adminTabsFor(ADMIN)).toHaveLength(8)
  })

  it('keeps members without panel permissions out', () => {
    expect(hasAdminAccess(SUBSCRIBER)).toBe(false)
    expect(hasAdminAccess(CREATOR)).toBe(false)
    expect(hasAdminAccess({ permissions: ['profiles.read_all', 'profiles.verify', 'catalogs.manage'] })).toBe(false)
  })

  it.each([
    ['pins.approve', ['solicitudes']],
    ['pins.write', ['pines']],
    ['projects.update_any', ['proyectos']],
    ['projects.delete_any', ['proyectos']],
    ['users.manage', ['usuarios', 'auditoria']],
    ['messages.moderate', ['mensajes', 'contacto']],
    ['profiles.audit_read', ['auditoria']],
  ])('opens with %s: %j', (permission, expected) => {
    expect(tabs(permission)).toEqual(expected)
  })

  it('never opens Roles by permission', () => {
    expect(tabs('users.manage', 'pins.approve', 'catalogs.manage')).not.toContain('roles')
  })
})

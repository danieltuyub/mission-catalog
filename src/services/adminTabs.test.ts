import { describe, expect, it } from 'vitest'
import { ADMIN, CREATOR, SUBSCRIBER } from '../test/auth'
import { adminTabsFor, hasAdminAccess } from './adminTabs'

/** The sections that permissions open, after the home page. */
const tabs = (...permissions: string[]) => adminTabsFor({ permissions }).slice(1).map((t) => t.id)

describe('admin tabs', () => {
  it('gives admins every tab', () => {
    expect(adminTabsFor(ADMIN)).toHaveLength(14)
  })

  it('keeps members without panel permissions out', () => {
    expect(hasAdminAccess(SUBSCRIBER)).toBe(false)
    expect(hasAdminAccess(CREATOR)).toBe(false)
    expect(hasAdminAccess({ permissions: ['profiles.read_all', 'profiles.edit_any'] })).toBe(false)
  })

  it.each([
    ['pins.approve', ['solicitudes']],
    ['profiles.authorize_pin', ['solicitudes']],
    ['profiles.verify', ['validaciones']],
    ['pins.write', ['pines']],
    ['projects.update_any', ['postulaciones', 'proyectos']],
    ['projects.delete_any', ['proyectos']],
    ['users.manage', ['usuarios', 'auditoria']],
    ['messages.moderate', ['mensajes', 'contacto']],
    ['profiles.audit_read', ['auditoria']],
    ['catalogs.manage', ['catalogos']],
    ['home.manage', ['portada']],
  ])('opens with %s: %j', (permission, expected) => {
    expect(tabs(permission)).toEqual(expected)
  })

  it('heads the menu with the home page, for whoever has a section', () => {
    expect(adminTabsFor({ permissions: ['catalogs.manage'] })[0]?.id).toBe('inicio')
    expect(adminTabsFor(SUBSCRIBER)).toEqual([])
  })

  it('never opens Roles by permission', () => {
    expect(tabs('users.manage', 'pins.approve', 'catalogs.manage')).not.toContain('roles')
  })
})
